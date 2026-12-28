"use client";
import { useLanguage } from "@/lib/i18n/context";
import { Activity, Wallet, Package, AlertTriangle } from "lucide-react";
type Position = { actualRevenue?: number; actualCost?: number; grossProfit?: number; poCost?: number; openPurchaseCommitments?: number; recordedCollections?: number; remainingCertifiedReceivable?: number; remainingCertifiedSubcontractPayable?: number; purchaseReviewCount?: number };
export default function FinancialPositionPanel({ position, showWork=false, periodReport=false }: {position?: Position | null; showWork?: boolean; periodReport?: boolean}) {
  const { locale } = useLanguage();
  const ar = locale === "ar";
  const tr = (a:string,b:string) => ar?a:b;
  const format = (v: number | undefined) => Number.isFinite(v) ? new Intl.NumberFormat(ar?"ar-SA":"en-SA",{style:"currency",currency:"SAR",minimumFractionDigits:2,maximumFractionDigits:2}).format(v!) : "—";
  if (!position || position.purchaseReviewCount === undefined) return <p className="rounded-xl border border-amber-400/30 p-3 text-amber-400 text-sm">{tr("بيانات المحرك المالي الموحد غير متاحة. تحقق من إصدار الخادم.","Unified financial data unavailable. Verify backend version.")}</p>;
  const groups = [
    ...(showWork ? [{ title:tr("الأداء التشغيلي","Operating performance"),icon:Activity, rows:[[tr("الأعمال المعتمدة قبل الضريبة","Certified work (excl. VAT)"),position.actualRevenue],[tr("تكاليف تشغيل مقدرة","Estimated operating costs"),position.actualCost],[tr("الفائض / العجز التشغيلي","Operating surplus / deficit"),position.grossProfit]] as [string,number|undefined][] }] : []),
    {title:tr("المشتريات والالتزامات","Procurement & commitments"),icon:Package,rows:[[tr("قيمة المواد المستلمة قبل الضريبة","Materials received (excl. VAT)"),position.poCost],[tr("التزامات الشراء المفتوحة حاليًا","Current open PO commitments"),position.openPurchaseCommitments]] as [string,number|undefined][]},
    {title:tr("المستحقات والسداد المسجل","Receivables & recorded settlements"),icon:Wallet,rows:[[tr("التحصيل المسجل محليًا","Locally recorded collections"),position.recordedCollections],[tr("المتبقي للمستخلصات المعتمدة","Certified receivables outstanding"),position.remainingCertifiedReceivable],[tr("المتبقي لمقاولي الباطن","Subcontractor balance outstanding"),position.remainingCertifiedSubcontractPayable]] as [string,number|undefined][]},
  ];
  return <section className="space-y-4 print:text-black">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold text-white print:text-black">{tr("الموقف المالي للمشروع","Project financial position")}</h2><span className="text-xs text-slate-400 print:text-black">{tr("ريال سعودي • مؤشرات تشغيلية","SAR • operational indicators")}</span></div>
    {groups.map(group=><div key={group.title} className="rounded-2xl border border-slate-700/70 bg-slate-900/50 p-4 print:bg-white print:border-slate-300">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-200 mb-3 print:text-black"><group.icon size={17} className="text-cyan-400 print:text-black"/>{group.title}</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">{group.rows.map(([label,v])=><div key={label} className="min-w-0 rounded-xl bg-slate-800/60 border border-slate-700/50 px-4 py-3 print:bg-white print:border-slate-300">
        <p className="text-xs text-slate-400 min-h-8 print:text-black">{label}</p><p dir="ltr" className={`font-semibold tabular-nums break-words text-xl mt-1 text-start ${v !== undefined && v < 0?'text-rose-400':'text-white print:text-black'}`}>{format(v)}</p>
      </div>)}</div>
    </div>)}
    {position.purchaseReviewCount>0 && <p className="flex items-center gap-2 rounded-xl border border-amber-400/30 p-3 text-amber-300 print:text-black text-sm"><AlertTriangle size={18}/>{tr("أوامر شراء تتطلب المراجعة","Purchase orders needing review")}: {position.purchaseReviewCount}</p>}
    <p className="text-xs leading-relaxed text-slate-400 print:text-black">{tr("الاستلام مقيم حسب أمر الشراء، لا تكلفة الاستهلاك المحاسبية. التحصيل والسداد بيانات محلية غير مثبتة بحركة النقد الفعلية.","Receipts use PO prices, not accounting consumption cost. Collections and settlements are local records, not verified cash movement.")} {periodReport && tr("الالتزامات رصيد حالي والتحصيل يخص مستخلصات الفترة لا تاريخ الدفع.","Commitments are current; collections relate to period invoices, not payment dates.")}</p>
  </section>;
}
