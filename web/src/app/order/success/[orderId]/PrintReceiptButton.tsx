'use client';

export default function PrintReceiptButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="btn-outline min-h-10 shrink-0 whitespace-nowrap border-stone-300 bg-white !px-3 !py-2 !text-xs !font-semibold shadow-xs hover:bg-stone-50"
    >
      Print Official Receipt / Download PDF
    </button>
  );
}
