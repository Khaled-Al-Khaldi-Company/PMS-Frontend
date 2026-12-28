"use client";
import { useState } from "react";
import axios from "axios";
import { RefreshCcw, Download, ShieldCheck } from "lucide-react";
import { useLanguage } from "@/lib/i18n/context";
import { API_BASE_URL } from "@/lib/api";

type Row = {reference:string; externalId:string|null; kind:string; localTotal:number; remoteTotal:number|null; difference:number|null; status:string; reason:string};
type Report = {page:number;pageSize:number;total:number;checkedAt:string;rows:Row[]};
const statusNames: Record<string,[string,string]> = {MATCHED_AMOUNT:["مطابق القيمة","Amount matched"],DIFFERENCE:["فرق مالي","Amount difference"],REVIEW:["تحتاج مراجعة","Review needed"],MISSING:["غير موجود","Not found"],UNLINKED:["غير مرتبط","Unlinked"],ERROR:["تعذر التحقق","Check failed"]};
const reasonNames: Record<string,[string,string]> = {IDENTITY:["هوية المستند غير مؤكدة","Document identity unverified"],TYPE:["نوع المستند غير مؤكد","Document type unverified"],PARTY:["الطرف غير مطابق أو غير مؤكد","Party mismatch or unverified"],CURRENCY:["العملة غير مؤكدة","Currency unverified"],DEFERRED:["استقطاعات مؤجلة","Deferred deductions"],TOTAL:["إجمالي غير متاح","Total unavailable"],NOT_FOUND:["لم يعثر على المستند","Document not found"],NO_LINK:["لا يوجد رقم ربط","No external ID"],CONFIG:["إعدادات الربط غير مكتملة","Integration not configured"],CONNECTION:["تعذر قراءة دفترة","Could not read Daftra"],AMOUNT:["مقارنة إجمالي المستند","Document total comparison"],UNVERIFIED:["غير مؤكد","Unverified"]};
export default function DaftraReconciliationPanel({projectId}:{projectId:string}) {
  const {locale}=useLanguage(); const ar=locale==="ar";
  const tr=(a:string,b:string)=>ar?a:b;
  const name=(dict:Record<string,[string,string]>,key:string)=>dict[key]?.[ar?0:1]??key;
  const [report,setReport]=useState<Report|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [onlyIssues,setOnlyIssues]=useState(false);
  const load=async (page=1)=>{
    setBusy(true);setError("");setReport(null);
    try {
      const token=localStorage.getItem("token");
      const {data}=await axios.get<Report>(`${API_BASE_URL}/v1/integration/daftra/reconciliation/${encodeURIComponent(projectId)}`,{params:{page},headers:{Authorization:`Bearer ${token}`}});
      if(!Array.isArray(data.rows)) throw new Error("Invalid response");
      setReport(data);
    } catch {setError(tr("تعذر قراءة المطابقة. تحقق من صلاحية المشروع وإصدار الخادم.","Unable to read reconciliation. Check project permissions and backend version."));}
    finally{setBusy(false);}
  };
  const money=(value:number|null)=>value===null||!Number.isFinite(value)?"—":new Intl.NumberFormat(ar?"ar-SA":"en-SA",{minimumFractionDigits:2,maximumFractionDigits:2}).format(value);
  const visible=report?.rows.filter(r=>!onlyIssues||r.status!=="MATCHED_AMOUNT")??[];
  const exportCsv=()=>{
    if(!report)return;
    const safe=(v:unknown)=>{let s=String(v??"");if(/^[=+@-]/.test(s)&&typeof v!=="number")s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
    const columns=[tr("رقم PMS","PMS reference"),tr("نوع المستند","Document type"),tr("رقم دفترة","Daftra ID"),tr("الإجمالي المحلي SAR","Local total SAR"),tr("إجمالي دفترة","Daftra total"),tr("الفرق","Difference"),tr("الحالة","Status"),tr("الملاحظة","Reason"),tr("تاريخ الفحص","Checked at")];
    const lines=[columns,...visible.map(r=>[r.reference,r.kind,r.externalId,r.localTotal,r.remoteTotal,r.difference,name(statusNames,r.status),name(reasonNames,r.reason),report.checkedAt])].map(row=>row.map(safe).join(",")).join("\r\n");
    const url=URL.createObjectURL(new Blob(["\uFEFF"+lines],{type:"text/csv;charset=utf-8"}));
    const link=document.createElement("a");link.href=url;link.download=`daftra-reconciliation-page-${report.page}.csv`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  const matched=report?.rows.filter(r=>r.status==="MATCHED_AMOUNT").length??0;
  return <section className="space-y-4 rounded-2xl border border-slate-700/70 bg-slate-900/60 p-4 sm:p-5 print:bg-white print:text-black">
    <div className="flex flex-wrap justify-between items-start gap-3"><div><h2 className="flex items-center gap-2 text-lg font-bold text-white print:text-black"><ShieldCheck size={20} className="text-cyan-400"/>{tr("مطابقة مستندات دفترة","Daftra document reconciliation")}</h2><p className="text-xs leading-relaxed text-slate-400 mt-2 print:text-black">{tr("قراءة فقط • عروض الأسعار وأوامر الشراء ليست إثباتًا للسداد. لا تُعدّل أي حالة أو ربط تلقائيًا.","Read only • Estimates and purchase orders do not prove payment. No automatic status or link changes.")}</p></div><button disabled={busy} onClick={()=>load(report?.page??1)} className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm text-white disabled:opacity-50 print:hidden"><RefreshCcw size={16} className={busy?"animate-spin":""}/>{busy?tr("جاري الفحص","Checking"):tr("فحص المطابقة","Check reconciliation")}</button></div>
    {error&&<p role="alert" className="text-sm rounded-lg bg-rose-500/10 text-rose-300 p-3">{error}</p>}
    {report&&<><div className="grid grid-cols-2 sm:grid-cols-3 gap-2">{[[tr("كل المستندات","All documents"),report.total],[tr("مطابق القيمة (الصفحة)","Amount matched (page)"),matched],[tr("غير مؤكد (الصفحة)","Unverified (page)"),report.rows.length-matched]].map(([label,value])=><div key={label} className="rounded-xl border border-slate-700 p-3 print:border-slate-300"><p className="text-xs text-slate-400 print:text-black">{label}</p><p className="text-2xl font-semibold tabular-nums text-white print:text-black">{value}</p></div>)}</div>
    <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400"><span>{tr("آخر فحص:","Checked:")} {new Date(report.checkedAt).toLocaleString(ar?"ar-SA":"en-SA")}</span><div className="flex gap-3 items-center print:hidden"><label className="flex gap-1 items-center"><input type="checkbox" checked={onlyIssues} onChange={e=>setOnlyIssues(e.target.checked)}/>{tr("الفروقات والمراجعة فقط","Issues only")}</label><button onClick={exportCsv} className="flex items-center gap-2 rounded-lg border border-slate-600 px-3 py-2 text-slate-200"><Download size={15}/>{tr("CSV الصفحة","Page CSV")}</button></div></div>
    <div className="overflow-x-auto rounded-xl border border-slate-700"><table className="min-w-[850px] w-full text-sm text-start"><thead className="bg-slate-800 text-slate-300 print:bg-slate-100 print:text-black"><tr>{[tr("PMS / النوع","PMS / type"),tr("رقم دفترة","Daftra ID"),tr("PMS (SAR)","PMS (SAR)"),tr("دفترة","Daftra"),tr("الفرق","Difference"),tr("نتيجة الفحص","Result")].map(h=><th key={h} className="px-3 py-3 text-start font-medium">{h}</th>)}</tr></thead><tbody>{visible.map((r,i)=><tr key={r.reference+r.kind+i} className="border-t border-slate-700/70 text-slate-100 print:text-black"><td className="p-3"><div className="font-semibold">{r.reference}</div><div className="text-xs text-slate-400">{r.kind==="ESTIMATE"?tr("عرض سعر","Estimate"):tr("أمر شراء","Purchase order")}</div></td><td className="p-3 tabular-nums">{r.externalId??"—"}</td><td className="p-3 tabular-nums">{money(r.localTotal)}</td><td className="p-3 tabular-nums">{money(r.remoteTotal)}</td><td className="p-3 tabular-nums">{money(r.difference)}</td><td className="p-3"><span className={`inline-block rounded-md px-2 py-1 text-xs ${r.status==="MATCHED_AMOUNT"?"bg-emerald-400/10 text-emerald-300":r.status==="DIFFERENCE"?"bg-rose-400/10 text-rose-300":"bg-amber-400/10 text-amber-300"} print:text-black`}>{name(statusNames,r.status)}</span><div className="text-xs text-slate-400 mt-1">{name(reasonNames,r.reason)}</div></td></tr>)}</tbody></table>{visible.length===0&&<p className="text-center text-slate-400 py-8">{tr("لا توجد مستندات للعرض في هذه الصفحة.","No documents to display on this page.")}</p>}</div>
    <div className="flex justify-between items-center text-sm text-slate-400 print:hidden"><button disabled={busy||report.page<=1} onClick={()=>load(report.page-1)} className="rounded-lg border border-slate-700 px-3 py-2 disabled:opacity-40">{tr("السابق","Previous")}</button><span>{report.page} / {Math.max(1,Math.ceil(report.total/report.pageSize))}</span><button disabled={busy||report.page*report.pageSize>=report.total} onClick={()=>load(report.page+1)} className="rounded-lg border border-slate-700 px-3 py-2 disabled:opacity-40">{tr("التالي","Next")}</button></div>
    </>}
  </section>;
}
