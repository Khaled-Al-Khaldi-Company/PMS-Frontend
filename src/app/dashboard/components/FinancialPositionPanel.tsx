"use client";
import { useLanguage } from "@/lib/i18n/context";
type Position = { actualRevenue?: number; actualCost?: number; grossProfit?: number; poCost?: number; openPurchaseCommitments?: number; recordedCollections?: number; remainingCertifiedReceivable?: number; remainingCertifiedSubcontractPayable?: number; purchaseReviewCount?: number };
export default function FinancialPositionPanel({ position, showWork=false, periodReport=false }: {position?: Position | null; showWork?: boolean; periodReport?: boolean}) {
  const { locale } = useLanguage();
  const ar = locale === "ar";
  if (!position || position.purchaseReviewCount === undefined) return <p className="rounded-xl border border-amber-400/30 p-3 text-amber-400 text-sm">{ar ? "بيانات المحرك المالي الموحد غير متاحة. تحقق من إصدار الخادم." : "Unified financial data unavailable. Verify backend version."}</p>;
  const rows: [string, number | undefined][] = [
    ...(showWork ? [[ar?"الأعمال المعتمدة قبل الضريبة":"Certified work (excl. VAT)",position.actualRevenue],[ar?"التكاليف التشغيلية المقدرة":"Estimated operating costs",position.actualCost],[ar?"الفائض / العجز التشغيلي":"Operating surplus / deficit",position.grossProfit]] as [string,number|undefined][] : []),
    [ar?"قيمة المواد المستلمة قبل الضريبة":"Materials received (excl. VAT)",position.poCost],
    [ar?"التزامات الشراء المفتوحة حاليًا":"Current open PO commitments",position.openPurchaseCommitments],
    [ar?"التحصيل المسجل للمستخلصات":"Recorded invoice collections",position.recordedCollections],
    [ar?"المتبقي للمستخلصات المعتمدة":"Certified receivables outstanding",position.remainingCertifiedReceivable],
    [ar?"المتبقي لمقاولي الباطن":"Subcontractor balance outstanding",position.remainingCertifiedSubcontractPayable],
  ];
  return <section className="space-y-3"><div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
    {rows.filter(([,v])=>v!==undefined).map(([label,v])=><div key={label} className="rounded-2xl border border-slate-700 bg-slate-900/60 p-4 print:bg-white print:text-black"><p className="text-sm text-slate-400 print:text-black">{label}</p><p dir="ltr" className={`font-bold font-mono text-lg mt-1 text-start ${Number(v)<0?'text-rose-400':'text-white print:text-black'}`}>SAR {Number(v).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})}</p></div>)}
  </div>{position.purchaseReviewCount>0 && <p className="rounded-xl border border-amber-400/30 p-3 text-amber-400 print:text-black text-sm">{ar?"أوامر شراء تتطلب المطابقة":"Purchase orders needing reconciliation"}: {position.purchaseReviewCount}</p>}
  <p className="text-xs text-slate-400 print:text-black">{ar?"الاستلام مقيم حسب أمر الشراء وليس تكلفة الاستهلاك المحاسبية. السداد من آخر بيانات الربط المسجلة وليس حركة النقد الفعلية.":"Receipt values use PO prices, not accounting consumption cost. Settlements reflect recorded integration data, not actual cash movement."} {periodReport && (ar?"الالتزامات رصيد حالي والتحصيل يخص مستخلصات الفترة وليس تاريخ الدفع.":"Commitments are current; collections relate to period invoices, not payment dates.")}</p></section>;
}
