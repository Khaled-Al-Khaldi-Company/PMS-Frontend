"use client";

import { useState, useEffect } from "react";
import { API_BASE_URL } from "@/lib/api";
import { useRouter, useParams } from "next/navigation";
import { 
  FileText, 
  ArrowRight,
  Printer,
  BadgeCheck,
  Clock,
  Wallet,
  Building,
  Calendar,
  ShieldAlert,
  Percent,
  Calculator,
  Loader2,
  AlertCircle,
  Edit3,
  RefreshCcw,
  FileSpreadsheet
} from "lucide-react";
import axios from "axios";
import { motion } from "framer-motion";
import { exportToCsv } from "@/lib/exportUtils";
import { resolveBillingMode, qtyToProgressPercent } from "@/lib/billingMode";
import { useDownloadPdf } from "@/hooks/useDownloadPdf";
import { useLanguage } from "@/lib/i18n/context";

function getLineContractQty(detail: any, invoice: any) {
  if (!detail.boqItemId) return 1;
  const ci = invoice?.contract?.items?.find((x: any) => x.boqItemId === detail.boqItemId);
  return Number(ci?.assignedQty ?? detail.boqItem?.quantity ?? 1);
}

function formatDetailProgress(
  detail: any,
  field: "previousQty" | "currentQty" | "totalQty",
  invoice?: any,
) {
  const mode = resolveBillingMode(detail.boqItem || {});
  const qty = Number(detail[field] ?? 0);
  const contractQty = getLineContractQty(detail, invoice);
  if (mode === "LUMP_SUM_PROGRESS") {
    if (field === "currentQty" && detail.currentProgressPercent != null) {
      return `${Number(detail.currentProgressPercent).toFixed(1)}%`;
    }
    return `${qtyToProgressPercent(qty, contractQty).toFixed(1)}%`;
  }
  return qty;
}
import PrintLetterhead from "../../components/PrintLetterhead";

export default function InvoiceViewPage() {
  const router = useRouter();
  const params = useParams();
  const invoiceId = params.id as string;
  const [invoice, setInvoice] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isPosting, setIsPosting] = useState(false);
  const [userPerms, setUserPerms] = useState<string[]>([]);
  const [userRole, setUserRole] = useState("");
  const { pdfRef, downloadPdf } = useDownloadPdf();
  const { t } = useLanguage();

  useEffect(() => {
    const userStr = localStorage.getItem("user");
    if (userStr) {
      try {
        const u = JSON.parse(userStr);
        setUserPerms(u.permissions || []);
        setUserRole(u.role || "");
      } catch (e) {}
    }
    if (invoiceId) fetchInvoice();
  }, [invoiceId]);

  const hasPermission = (perm: string) => {
    if (userRole === "Admin" || userRole === "System Admin") return true;
    return userPerms.includes(perm);
  };

  const fetchInvoice = async () => {
    try {
      const token = localStorage.getItem("token");
      const res = await axios.get(`${API_BASE_URL}/v1/invoices/${invoiceId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setInvoice(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSyncPayment = async () => {
    setIsSyncing(true);
    try {
      const token = localStorage.getItem("token");
      const { data } = await axios.post(`${API_BASE_URL}/v1/invoices/${invoiceId}/sync-payment`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      await fetchInvoice();
      alert(data?.reconciliation?.status === 'MATCHED_AMOUNT' ? 'تمت مطابقة قيمة المستند. لم يتم إثبات السداد أو تعديل حالته.' : 'يحتاج المستند للمراجعة. لم يتم تعديل حالة السداد أو الربط.');
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || "خطأ مجهول";
      alert(`فشل المزامنة مع دفترة: ${msg}`);
      // Refresh local record without assuming payment or reverting certification.
      await fetchInvoice();
    } finally {
      setIsSyncing(false);
    }
  };



  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh]">
        <Loader2 className="animate-spin text-emerald-500 mb-4" size={48} />
        <p className="text-slate-400">{t("common.loading")}</p>
      </div>
    );
  }

  if (!invoice) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh]">
        <AlertCircle className="text-rose-500 mb-4" size={48} />
        <p className="text-slate-400">{t("common.noData")}</p>
        <button onClick={() => router.back()} className="mt-4 text-emerald-500 hover:underline">{t("common.back")}</button>
      </div>
    );
  }

  const statusMap: Record<string, { label: string, color: string, bg: string, icon: any }> = {
    DRAFT: { label: t("invoice.status.draft"), color: "text-amber-400", bg: "bg-amber-500/10 border-amber-500/20", icon: Clock },
    CERTIFIED: { label: t("invoice.status.certified"), color: "text-blue-400", bg: "bg-blue-500/10 border-blue-500/20", icon: FileText },
    PAID: { label: t("invoice.status.paid"), color: "text-emerald-400", bg: "bg-emerald-500/10 border-emerald-500/20", icon: BadgeCheck },
  };

  const statusInfo = statusMap[invoice.status] || statusMap['DRAFT'];
  const StatusIcon = statusInfo.icon;
  const totalDeductions = Number(invoice.retentionAmount) + Number(invoice.advanceDeduction) + Number(invoice.delayPenalty) + Number(invoice.otherDeductions);

  const handleCertify = async () => {
    if (!confirm("هل أنت متأكد من رغبتك في اعتماد المستخلص؟")) return;

    try {
      const token = localStorage.getItem("token");
      await axios.patch(`${API_BASE_URL}/v1/invoices/${invoiceId}/certify`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      const pushNow = confirm("تم اعتماد المستخلص محلياً بنجاح!\nهل تريد ترحيله إلى دفترة الآن؟");
      await fetchInvoice();
      
      if (pushNow) {
        await handlePostToDaftra(true);
      }
    } catch (err: any) {
      const errData = err.response?.data?.message || err.response?.data || err.message;
      alert(`حدث خطأ أثناء اعتماد المستخلص:\n${typeof errData === 'object' ? JSON.stringify(errData, null, 2) : errData}`);
    }
  };

  const handlePostToDaftra = async (bypassConfirm = false) => {
    if (!bypassConfirm && !confirm("هل أنت متأكد من رغبتك في ترحيل هذا المستخلص إلى دفترة؟")) return;

    setIsPosting(true);
    try {
      const token = localStorage.getItem("token");
      const response = await axios.post(`${API_BASE_URL}/v1/integration/daftra/push-invoice/${invoiceId}`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const daftraId = response.data?.externalId || "N/A";
      alert(`تم ترحيل المستخلص إلى دفترة بنجاح!\nرقم الربط في دفترة: ${daftraId}`);
      await fetchInvoice();
    } catch (err: any) {
      const msg = err.response?.data?.message || err.message || "خطأ مجهول";
      alert(`فشل الترحيل إلى دفترة: ${msg}`);
    } finally {
      setIsPosting(false);
    }
  };

  const handleExportExcel = () => {
    if (!invoice?.details) return;
    const exportData = invoice.details.map((detail: any, index: number) => ({
      "م": index + 1,
      "البند": detail.boqItem?.description || detail.description,
      "السابق": formatDetailProgress(detail, "previousQty", invoice),
      "الحالي": formatDetailProgress(detail, "currentQty", invoice),
      "الإجمالي": formatDetailProgress(detail, "totalQty", invoice),
      "سعر الوحدة": detail.unitPrice,
      "القيمة الحالية": detail.currentValue
    }));
    exportToCsv(`Invoice_${invoice.invoiceNumber}.csv`, exportData);
  };

  return (
    <>
    {/* Screen View */}
    <div className="space-y-8 w-full animate-in fade-in zoom-in-95 duration-500 relative max-w-[1400px] mx-auto pb-12 print:hidden">
      <div className="absolute top-0 right-1/4 w-96 h-96 bg-emerald-600/10 rounded-full blur-[120px] pointer-events-none -z-10" />

      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <button onClick={() => router.push('/dashboard/invoices')} className="p-3 rounded-2xl bg-white/5 hover:bg-white/10 text-slate-300 transition-colors shadow-lg">
            <ArrowRight size={22} />
          </button>
          <div>
            <h1 className="text-3xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-teal-300 mb-1 flex items-center gap-3">
              مستخلص رقم #{invoice.invoiceNumber}
            </h1>
            <p className="text-slate-400 text-sm flex items-center gap-2">
              <Calendar size={14} className="opacity-70" /> {new Date(invoice.issueDate).toLocaleDateString('ar-SA')}
            </p>
          </div>
        </div>
        
        <div className="flex items-center gap-4">
          <div className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold border ${statusInfo.color} ${statusInfo.bg} shadow-soft`}>
            <StatusIcon size={18} className="opacity-80" />
            {statusInfo.label}
          </div>
          
          {invoice.status === 'DRAFT' && hasPermission('INVOICE_CREATE') && (
            <button 
              onClick={() => router.push(`/dashboard/invoices/${invoiceId}/edit`)}
              className="flex items-center gap-2 px-5 py-2.5 bg-amber-500/10 hover:bg-amber-500 text-amber-500 hover:text-white rounded-xl transition-all border border-amber-500/20 shadow-lg font-medium group"
            >
              <Edit3 size={18} className="group-hover:rotate-12 transition-transform" /> تعديل المسودة
            </button>
          )}

          {/* زر الاعتماد - يظهر للمسودات فقط */}
          {invoice.status === 'DRAFT' && hasPermission('INVOICE_APPROVE') && (
            <button
              onClick={handleCertify}
              className="flex items-center gap-2 px-5 py-2.5 bg-emerald-500/10 hover:bg-emerald-500 text-emerald-400 hover:text-white rounded-xl transition-all border border-emerald-500/20 shadow-lg font-bold group"
            >
              <BadgeCheck size={18} className="group-hover:scale-110 transition-transform" />
              اعتماد المستخلص رسمياً
            </button>
          )}

          {/* زر الترحيل لدفترة - يظهر للمستخلصات المعتمدة غير المربوطة بدفترة */}
          {invoice.status === 'CERTIFIED' && !invoice.daftraInvoiceId && hasPermission('INVOICE_APPROVE') && (
            <button
              onClick={handlePostToDaftra}
              disabled={isPosting}
              className="flex items-center gap-2 px-5 py-2.5 bg-indigo-500/10 hover:bg-indigo-500 text-indigo-400 hover:text-white rounded-xl transition-all border border-indigo-500/20 shadow-lg font-bold group disabled:opacity-50"
            >
              <RefreshCcw size={18} className={`transition-transform duration-500 ${isPosting ? 'animate-spin' : 'group-hover:rotate-180'}`} />
              {isPosting ? 'جاري الترحيل...' : 'ترحيل إلى دفترة'}
            </button>
          )}

          {/* زر تحديث من دفترة - يظهر للمستخلصات المعتمدة المربوطة بدفترة */}
          {invoice.status === 'CERTIFIED' && invoice.daftraInvoiceId && hasPermission('INVOICE_APPROVE') && (
            <button 
              onClick={handleSyncPayment}
              disabled={isSyncing}
              className="flex items-center gap-2 px-5 py-2.5 bg-blue-500/10 hover:bg-blue-500 text-blue-400 hover:text-white rounded-xl transition-all border border-blue-500/20 shadow-lg font-bold group disabled:opacity-50"
            >
              <RefreshCcw size={18} className={`transition-transform duration-500 ${isSyncing ? 'animate-spin' : 'group-hover:rotate-180'}`} /> 
              {isSyncing ? 'جاري التحديث...' : 'فحص مستند دفترة'}
            </button>
          )}

          <button onClick={handleExportExcel} className="flex items-center gap-2 px-5 py-2.5 bg-indigo-500/10 hover:bg-indigo-500 text-indigo-400 hover:text-white rounded-xl transition-all border border-indigo-500/20 shadow-lg font-medium group">
             <FileSpreadsheet size={18} className="group-hover:scale-110 transition-transform" /> Excel
          </button>
          <button onClick={() => downloadPdf(`Invoice_${invoice?.invoiceNumber || 'draft'}.pdf`)} className="flex items-center gap-2 px-5 py-2.5 bg-rose-800 hover:bg-rose-700 text-rose-300 rounded-xl transition-colors border border-rose-700 shadow-lg font-medium">
            <Printer size={18} /> {t("common.pdf")}
          </button>
          <button onClick={() => window.print()} className="flex items-center gap-2 px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl transition-colors border border-slate-700 shadow-lg font-medium">
            <Printer size={18} /> {t("common.print")}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Info Cards */}
        <div className="lg:col-span-2 space-y-6">
          <div className="glass-dark border border-white/5 rounded-3xl p-6 shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/5 rounded-full blur-3xl" />
            
            <h3 className="text-lg font-bold text-white mb-6 border-b border-white/5 pb-4 flex items-center gap-2">
              <Building className="text-emerald-400" size={20} /> {t("invoice.projectDetails")}
            </h3>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="bg-slate-900/50 p-4 rounded-2xl border border-slate-800">
                <p className="text-xs text-slate-500 mb-1">المشروع</p>
                <p className="text-base font-bold text-white">{invoice.project?.name}</p>
                <p className="text-sm font-mono text-slate-400 mt-1 uppercase">{invoice.project?.code}</p>
              </div>
              
              <div className="bg-slate-900/50 p-4 rounded-2xl border border-slate-800">
                <p className="text-xs text-slate-500 mb-1">
                  {invoice.contract?.type === 'MAIN_CONTRACT' ? 'العميل (الجهة المالكة)' : 'المقاول (صاحب العقد)'}
                </p>
                <p className="text-base font-bold text-white">
                  {invoice.contract?.type === 'MAIN_CONTRACT' 
                    ? (invoice.project?.client?.name || "عميل غير مسجل") 
                    : (invoice.contract?.subcontractor?.name || "مقاول غير مسجل")}
                </p>
                <p className="text-sm font-mono text-slate-400 mt-1">Ref: {invoice.contract?.referenceNumber}</p>
              </div>
            </div>
          </div>

          <div className="glass-dark border border-white/5 rounded-3xl p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-white mb-6 border-b border-white/5 pb-4 flex items-center gap-2">
              <FileText className="text-emerald-400" size={20} /> تفاصيل بنود الأعمال المنفذة
            </h3>
            
            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead className="bg-slate-900/60 text-slate-400 border-b border-white/10">
                  <tr>
                    <th className="px-4 py-3 font-medium">{t("invoice.boqTable.item")}</th>
                    <th className="px-4 py-3 font-medium text-center">{t("invoice.boqTable.previous")}</th>
                    <th className="px-4 py-3 font-medium text-center text-emerald-400">{t("invoice.boqTable.current")}</th>
                    <th className="px-4 py-3 font-medium text-center">{t("invoice.boqTable.total")}</th>
                    <th className="px-4 py-3 font-medium text-center">{t("invoice.boqTable.category")}</th>
                    <th className="px-4 py-3 font-medium text-center">{t("invoice.boqTable.currentValue")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 text-slate-300">
                  {invoice.details?.map((detail: any, i: number) => (
                    <tr key={detail.id} className={`hover:bg-slate-800/30 transition-colors ${!detail.boqItemId ? 'bg-amber-500/[0.03]' : ''}`}>
                      <td className="px-4 py-4 w-[280px]">
                        <p className="font-semibold text-white mb-1 truncate" title={detail.boqItem?.description || detail.description}>{detail.boqItem?.description || detail.description}</p>
                        {detail.boqItem?.itemCode ? <p className="text-xs text-slate-500 font-mono">{detail.boqItem?.itemCode}</p> : detail.description ? <p className="text-[10px] text-amber-500/60 font-mono">أمر تغييري</p> : null}
                      </td>
                      <td className="px-4 py-4 text-center font-mono text-slate-400">{formatDetailProgress(detail, "previousQty", invoice)}</td>
                      <td className="px-4 py-4 text-center font-mono font-bold text-emerald-400 bg-emerald-500/5">{formatDetailProgress(detail, "currentQty", invoice)}</td>
                      <td className="px-4 py-4 text-center font-mono text-blue-400">{formatDetailProgress(detail, "totalQty", invoice)}</td>
                      <td className="px-4 py-4 text-center font-mono">{Number(detail.unitPrice).toLocaleString()}</td>
                      <td className="px-4 py-4 text-center font-mono font-bold text-white">{Number(detail.currentValue).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Financial Summary */}
        <div className="w-full space-y-6">
          <div className="glass-dark border border-white/5 rounded-3xl p-6 shadow-2xl sticky top-24">
             <h3 className="text-xl font-bold text-emerald-400 mb-6 border-b border-emerald-500/20 pb-4 flex items-center gap-2">
               <Calculator size={22} /> الملخص المالي
             </h3>
             
             <div className="space-y-5 mb-8">
               <div className="flex justify-between items-center text-base">
                  <span className="text-slate-300">{t("invoice.financialSummary.gross")}</span>
                 <span className="font-mono text-white font-bold">SAR {Number(invoice.grossAmount).toLocaleString(undefined, {minimumFractionDigits: 2})}</span>
               </div>
               
               <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800/50 space-y-3">
                 <div className="flex justify-between items-center text-sm">
                    <span className="text-rose-400 flex items-center gap-1.5"><ShieldAlert size={14} /> {t("invoice.financialSummary.retention", { percent: invoice.retentionPercent })}</span>
                   <span className="font-mono text-rose-400">- {Number(invoice.retentionAmount).toLocaleString(undefined, {minimumFractionDigits: 2})}</span>
                 </div>
                 
                 {Number(invoice.advanceDeduction) > 0 && (
                   <div className="flex justify-between items-center text-sm">
                     <span className="text-amber-400 flex items-center gap-1.5"><Wallet size={14} /> دفعة مقدمة المستردة</span>
                     <span className="font-mono text-amber-400">- {Number(invoice.advanceDeduction).toLocaleString(undefined, {minimumFractionDigits: 2})}</span>
                   </div>
                 )}

                 {Number(invoice.delayPenalty) > 0 && (
                   <div className="flex justify-between items-center text-sm">
                     <span className="text-rose-500 flex items-center gap-1.5"><Clock size={14} /> غرامات تأخير</span>
                     <span className="font-mono text-rose-500">- {Number(invoice.delayPenalty).toLocaleString(undefined, {minimumFractionDigits: 2})}</span>
                   </div>
                 )}

                 {Number(invoice.otherDeductions) > 0 && (
                   <div className="flex justify-between items-center text-sm">
                      <span className="text-slate-400 flex items-center gap-1.5"><Percent size={14} /> {t("invoice.financialSummary.otherDeductions")}</span>
                     <span className="font-mono text-slate-400">- {Number(invoice.otherDeductions).toLocaleString(undefined, {minimumFractionDigits: 2})}</span>
                   </div>
                 )}
                 
                 <div className="pt-2 mt-2 border-t border-slate-800 flex justify-between items-center text-xs font-semibold">
                   <span className="text-slate-500">إجمالي الاستقطاعات</span>
                   <span className="font-mono text-rose-400 text-sm">SAR {totalDeductions.toLocaleString(undefined, {minimumFractionDigits: 2})}</span>
                 </div>
               </div>

               <div className="flex justify-between items-center text-sm py-3 border-y border-white/5">
                  <span className="text-blue-400 flex items-center gap-2"><Percent size={16} /> {t("invoice.financialSummary.tax", { percent: invoice.taxPercent })}</span>
                 <span className="font-mono text-blue-400 font-bold">+ {Number(invoice.taxAmount).toLocaleString(undefined, {minimumFractionDigits: 2})}</span>
               </div>

               <div className="pt-4 flex flex-col gap-2">
                  <span className="text-emerald-400 font-black text-lg text-center bg-emerald-500/10 py-1 rounded-xl">{t("invoice.financialSummary.net")}</span>
                 <span className="font-mono text-emerald-400 font-black text-3xl text-center">SAR {Number(invoice.netAmount).toLocaleString(undefined, {minimumFractionDigits: 2})}</span>
               </div>
             </div>

              {/* Payment Status Tracker Section */}
              <div className="mt-6 border-t border-white/10 pt-6 animate-in slide-in-from-bottom flex flex-col gap-4">
                <div className="flex justify-between items-center bg-slate-900/40 p-3 rounded-xl border border-slate-800">
                  <h4 className="text-slate-300 font-bold flex items-center gap-2">
                    <Wallet size={18} className="text-indigo-400" /> الإدارة المالية 
                  </h4>
                  {invoice.status === 'CERTIFIED' && hasPermission('INVOICE_APPROVE') && (
                    <button 
                      onClick={handleSyncPayment}
                      disabled={isSyncing}
                      className="text-xs bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 px-4 py-2 rounded-xl font-bold flex items-center gap-2 transition-all disabled:opacity-50 hover:scale-105"
                    >
                      <RefreshCcw size={14} className={isSyncing ? "animate-spin" : ""} />
                      {isSyncing ? "جاري الاستشعار..." : "فحص مستند دفترة"}
                    </button>
                  )}
                </div>

                <div className={`p-4 rounded-2xl flex flex-col gap-3 relative overflow-hidden border transition-all ${
                  invoice.paymentStatus === 'PAID' ? 'bg-emerald-500/10 border-emerald-500/30' : 
                  invoice.paymentStatus === 'PARTIAL' ? 'bg-amber-500/10 border-amber-500/30' : 
                  'bg-rose-500/10 border-rose-500/30'
                }`}>
                  <div className="flex justify-between items-center text-sm font-bold text-white mb-2">
                    <span className="opacity-80">حالة السداد الحالية:</span>
                    <span className={`px-3 py-1.5 rounded-lg border ${
                      invoice.paymentStatus === 'PAID' ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' : 
                      invoice.paymentStatus === 'PARTIAL' ? 'bg-amber-500/20 text-amber-400 border-amber-500/30' : 
                      'bg-rose-500/20 text-rose-400 border-rose-500/30'
                    }`}>
                      {invoice.paymentStatus === 'PAID' ? 'مسدد بالكامل' : 
                       invoice.paymentStatus === 'PARTIAL' ? 'سداد جزئي' : 
                       'لم يُسدد بعد (بانتظار الصرف)'}
                    </span>
                  </div>
                  
                  <div className="flex justify-between items-center bg-slate-950/40 p-3 rounded-xl border border-white/5">
                    <span className="text-slate-400 text-xs font-bold w-1/2 text-center border-l border-white/10">المتبقي للصرف<br/>
                      <span className="text-white text-base">SAR {(Number(invoice.netAmount) - Number(invoice.paidAmount)).toLocaleString(undefined, {minimumFractionDigits: 2})}</span>
                    </span>
                    <span className="text-slate-400 text-xs font-bold w-1/2 text-center">ما تم صرفه<br/>
                      <span className="text-emerald-400 text-base">SAR {Number(invoice.paidAmount).toLocaleString(undefined, {minimumFractionDigits: 2})}</span>
                    </span>
                  </div>
                </div>
              </div>

             {invoice.status === 'DRAFT' && hasPermission('INVOICE_APPROVE') && (
               <button 
                 onClick={handleCertify}
                 className="w-full mt-4 flex justify-center items-center gap-2 px-6 py-4 rounded-xl font-bold bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-[0_0_20px_rgba(79,70,229,0.3)] hover:shadow-[0_0_30px_rgba(79,70,229,0.5)] transition-all hover:-translate-y-1">
                 <BadgeCheck size={20} />
                 اعتماد المستخلص رسمياً
               </button>
             )}

             {invoice.status === 'CERTIFIED' && !invoice.daftraInvoiceId && hasPermission('INVOICE_APPROVE') && (
               <button 
                 onClick={handlePostToDaftra}
                 disabled={isPosting}
                 className="w-full mt-4 flex justify-center items-center gap-2 px-6 py-4 rounded-xl font-bold bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white shadow-[0_0_20px_rgba(99,102,241,0.3)] hover:shadow-[0_0_30px_rgba(99,102,241,0.5)] transition-all hover:-translate-y-1 disabled:opacity-50 disabled:cursor-not-allowed">
                 <RefreshCcw size={20} className={isPosting ? "animate-spin" : ""} />
                 {isPosting ? 'جاري الترحيل إلى دفترة...' : 'ترحيل إلى دفترة'}
               </button>
             )}
          </div>
        </div>
      </div>
    </div>

      {/* Print View (Professional Certificate) */}
    <div ref={pdfRef} className="hidden print:block print-on-letterhead text-black font-sans bg-white" dir="rtl">
      {/* ===== الورقة الرسمية كخلفية ===== */}
      <PrintLetterhead />

      <div className="pt-20 px-8 flex flex-col justify-between" style={{ minHeight: 'calc(297mm - 130px - 90px)' }}>

      {/* ===== البيانات فوق الورقة ===== */}
         <div>
          <div className="mb-6 flex justify-between items-start">
            <h1 className="text-xl font-black text-slate-900">{t("invoice.certificate")}</h1>
            <div className="inline-block bg-slate-50 px-3 py-2 rounded-lg border border-slate-200">
              <p className="text-xs font-bold text-slate-800">{t("invoice.number")}: <span className="font-mono text-emerald-700">#{invoice.invoiceNumber}</span></p>
              <p className="text-xs font-bold text-slate-800 mt-1">{t("invoice.issueDate")}: <span className="font-mono">{new Date(invoice.issueDate).toLocaleDateString('en-GB')}</span></p>
           </div>
         </div>

      {/* Meta Info */}
      <div className="grid grid-cols-2 gap-6 mb-6 text-xs">
        <div className="bg-white p-3 border-2 border-slate-200 rounded-lg">
          <p className="text-slate-500 font-bold mb-1 uppercase text-[10px] tracking-wider border-b border-slate-100 pb-1">{t("invoice.projectDetails")}:</p>
          <p className="mb-1"><span className="font-bold text-slate-500 w-28 inline-block">المشروع:</span> <span className="font-bold text-sm font-mono text-emerald-700">{invoice.project?.code}</span> | <span className="font-bold">{invoice.project?.name}</span></p>
          <p className="mb-1"><span className="font-bold text-slate-500 w-28 inline-block">{t("invoice.invoiceDate")}:</span> <span className="font-bold font-mono">{new Date(invoice.issueDate).toLocaleDateString('en-GB')}</span></p>
        </div>
        <div className="bg-white p-3 border-2 border-slate-200 rounded-lg">
          <p className="text-slate-500 font-bold mb-1 uppercase text-[10px] tracking-wider border-b border-slate-100 pb-1">{t("invoice.contractorDetails")}:</p>
          <p className="mb-1"><span className="font-bold text-slate-500 w-28 inline-block">الاسم:</span> <span className="font-black text-sm text-slate-900">{invoice.contract?.type === 'MAIN_CONTRACT' ? invoice.project?.client?.name : invoice.contract?.subcontractor?.name}</span></p>
          <p className="mb-1"><span className="font-bold text-slate-500 w-28 inline-block">{t("invoice.contractRef")}:</span> <span className="font-bold font-mono text-indigo-700">{invoice.contract?.referenceNumber}</span></p>
        </div>
      </div>

      {/* BOQ Items Table */}
      <table className="w-full text-right border-collapse mb-6 print:w-full break-inside-auto">
        <thead>
          <tr className="bg-slate-100 border-2 border-slate-800 text-black">
            <th className="p-1.5 border-2 border-slate-800 text-center font-bold text-[10px]">{t("invoice.boqTable.item")}</th>
            <th className="p-1.5 border-2 border-slate-800 text-center font-bold text-[10px] w-14">{t("invoice.boqTable.previous")}</th>
            <th className="p-1.5 border-2 border-slate-800 text-center font-bold text-[10px] w-14">{t("invoice.boqTable.current")}</th>
            <th className="p-1.5 border-2 border-slate-800 text-center font-bold text-[10px] w-14">{t("invoice.boqTable.total")}</th>
            <th className="p-1.5 border-2 border-slate-800 text-center font-bold text-[10px] w-20">{t("invoice.boqTable.category")}</th>
            <th className="p-1.5 border-2 border-slate-800 text-center font-bold text-[10px] w-28">{t("invoice.boqTable.currentValue")}</th>
          </tr>
        </thead>
        <tbody>
          {invoice.details?.map((detail: any) => (
            <tr key={detail.id} className="border-2 border-slate-800 break-inside-avoid">
              <td className="p-1.5 border-2 border-slate-800 font-bold text-[11px]">{detail.boqItem?.description || detail.description}</td>
              <td className="p-1.5 border-2 border-slate-800 text-center font-mono text-[11px]">{formatDetailProgress(detail, "previousQty", invoice)}</td>
              <td className="p-1.5 border-2 border-slate-800 text-center font-mono font-black text-[11px]">{formatDetailProgress(detail, "currentQty", invoice)}</td>
              <td className="p-1.5 border-2 border-slate-800 text-center font-mono text-[11px]">{formatDetailProgress(detail, "totalQty", invoice)}</td>
              <td className="p-1.5 border-2 border-slate-800 text-center font-mono text-[11px]">{Number(detail.unitPrice).toLocaleString()}</td>
              <td className="p-1.5 border-2 border-slate-800 text-left font-black font-mono text-[11px]">{Number(detail.currentValue).toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Financial Summary */}
      <div className="flex justify-end mb-8 break-inside-avoid">
        <div className="w-2/3 border-2 border-slate-900 rounded-lg overflow-hidden">
          <table className="w-full text-right border-collapse">
            <tbody>
              <tr className="border-b border-slate-200">
                 <td className="p-2 text-[11px] font-bold bg-slate-50 text-slate-700">{t("invoice.financialSummary.gross")}:</td>
                 <td className="p-2 text-[11px] font-mono font-black text-left">{Number(invoice.grossAmount).toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
              </tr>
              {Number(invoice.retentionAmount) > 0 && (
                <tr className="border-b border-slate-200 text-black">
                   <td className="p-2 text-[11px] font-bold text-slate-600">{t("invoice.financialSummary.retention", { percent: invoice.retentionPercent })}:</td>
                   <td className="p-2 text-[11px] font-mono font-bold text-left text-rose-700">- {Number(invoice.retentionAmount).toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
                </tr>
              )}
              {totalDeductions > Number(invoice.retentionAmount) && (
                <tr className="border-b border-slate-200 text-black">
                   <td className="p-2 text-[11px] font-bold text-slate-600">{t("invoice.financialSummary.otherDeductions")}:</td>
                   <td className="p-2 text-[11px] font-mono font-bold text-left text-rose-700">- {(totalDeductions - Number(invoice.retentionAmount)).toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
                </tr>
              )}
              <tr className="border-b border-slate-200 text-black">
                 <td className="p-2 text-[11px] font-bold bg-slate-50 text-slate-700">{t("invoice.financialSummary.tax", { percent: invoice.taxPercent })}:</td>
                 <td className="p-2 text-[11px] font-mono font-black text-left text-indigo-700">+ {Number(invoice.taxAmount).toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
              </tr>
              <tr className="bg-slate-900 text-white text-sm">
                 <td className="p-3 font-black">{t("invoice.financialSummary.net")}:</td>
                 <td className="p-3 font-mono font-black text-left text-base">SAR {Number(invoice.netAmount).toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

        </div>{/* end content wrapper */}

      {/* Signatures */}
      <div className="mt-8 pt-4 break-inside-avoid border-t-2 border-slate-100 text-black">
        <h3 className="font-black text-sm mb-6 border-b-2 border-slate-800 pb-1 w-max text-slate-800 uppercase tracking-widest">{t("invoice.approvals")}:</h3>
        <div className="grid grid-cols-4 gap-4 text-center text-[10px]">
          <div className="flex flex-col items-center">
            <p className="font-bold text-slate-800 mb-12 uppercase tracking-widest text-[10px]">{t("invoice.contractor")}</p>
            <p className="text-slate-400 w-full border-b border-dashed border-slate-400 mt-auto"></p>
          </div>
          <div className="flex flex-col items-center">
            <p className="font-bold text-slate-800 mb-2 uppercase tracking-widest text-[10px]">{t("invoice.siteEngineer")}</p>
            <div className="border border-slate-200 bg-slate-50 text-slate-700 px-2 py-1.5 rounded-lg inline-block text-center w-36">
              <div className="absolute inset-0 bg-slate-100 opacity-50"></div>
               <p className="text-[8px] font-bold uppercase tracking-widest mb-0.5 border-b border-slate-200 pb-0.5">{t("invoice.ePrepared")}</p>
              <p className="text-[10px] font-black mt-0.5">{invoice.createdBy || (typeof window !== 'undefined' ? JSON.parse(localStorage.getItem('user') || '{}').name : '') || 'مهندس المشروع'}</p>
              <p className="text-[7px] font-mono mt-0.5">{new Date(invoice.createdAt).toLocaleDateString('en-GB')}</p>
            </div>
          </div>
          <div className="flex flex-col items-center">
             <p className="font-bold text-slate-800 mb-12 uppercase tracking-widest text-[10px]">{t("invoice.projectManager")}</p>
             <p className="text-slate-400 w-full border-b border-dashed border-slate-400 mt-auto"></p>
          </div>
          <div className="flex flex-col items-center">
            <p className="font-bold text-slate-800 mb-2 uppercase tracking-widest text-[10px]">{t("invoice.financeApproval")}</p>
            {invoice.status === 'CERTIFIED' || invoice.paymentStatus === 'PAID' ? (
              <div className="border-2 border-emerald-500 bg-emerald-50 text-emerald-800 px-2 py-1.5 rounded-lg inline-block text-center w-44 relative overflow-hidden transform -rotate-2 mt-1">
                <div className="absolute inset-0 bg-emerald-500 opacity-5"></div>
                <p className="text-[8px] font-black uppercase tracking-widest mb-0.5 border-b border-emerald-200 pb-0.5 text-emerald-600">{t("invoice.eApproved")}</p>
                <p className="text-[10px] font-black mt-0.5">{invoice.approvedBy || (typeof window !== 'undefined' ? JSON.parse(localStorage.getItem('user') || '{}').name : '') || 'المدير المالي'}</p>
                <p className="text-[7px] font-mono mt-0.5">{invoice.approvedAt ? new Date(invoice.approvedAt).toLocaleString('en-GB') : new Date(invoice.updatedAt).toLocaleString('en-GB')}</p>
              </div>
            ) : (
              <p className="text-slate-400 w-full border-b border-dashed border-slate-400 mt-auto"></p>
            )}
          </div>
      </div>

      </div>{/* end signatures */}

      </div>{/* end flex wrapper */}

    </div>
    </>
  );
}
