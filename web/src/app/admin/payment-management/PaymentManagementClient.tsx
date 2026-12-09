'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Calculator,
  CheckCircle2,
  Clock3,
  CreditCard,
  Download,
  HandCoins,
  ReceiptText,
  Search,
  Wallet,
  X,
} from 'lucide-react';
import type { AdminPaymentManagementData } from '@/lib/db';

const PAGE_SIZE = 10;

const peso = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
});

function formatAmount(amount: number | null) {
  return amount == null ? '—' : peso.format(amount);
}

function formatDate(iso: string) {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso || '—';
  return parsed.toLocaleString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatMethod(method: string) {
  switch (method) {
    case 'gcash':
      return 'GCash';
    case 'free':
      return 'Free Workshop';
    case 'cash_on_delivery':
      return 'Cash on Delivery';
    default:
      return method.replaceAll('_', ' ');
  }
}

function formatStatusLabel(status: string) {
  switch (status) {
    case 'awaiting_payment':
      return 'Awaiting Payment';
    case 'paid':
      return 'Paid';
    case 'pending':
      return 'Pending';
    case 'cancelled':
      return 'Cancelled';
    case 'failed':
      return 'Failed';
    default:
      return status.replaceAll('_', ' ');
  }
}

function statusStyle(status: string) {
  if (status === 'paid' || status === 'completed' || status === 'received') {
    return 'border-ochre-300 bg-ochre-100 text-ochre-900';
  }
  if (status === 'failed' || status === 'cancelled' || status === 'awaiting_payment') {
    return 'border-crimson-200 bg-crimson-50 text-crimson-700';
  }
  return 'border-abaca-300 bg-canvas text-charcoal-800';
}

type ActiveTab = 'transactions' | 'earnings';
type StatusFilter = 'all' | 'paid' | 'awaiting_payment' | 'pending' | 'cancelled';

export default function PaymentManagementClient({
  payments,
  earnings,
}: AdminPaymentManagementData) {
  const [tab, setTab] = useState<ActiveTab>('transactions');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const summary = useMemo(() => {
    const recorded = payments.filter((p) => p.transactionId != null);
    const paidCount = payments.filter((p) => p.status === 'paid').length;
    const awaitingCount = payments.filter((p) => p.status === 'awaiting_payment').length;
    const totalCommission = recorded.reduce((s, p) => s + (p.platformCommission ?? 0), 0);
    const totalArtisanPayout = recorded.reduce((s, p) => s + (p.artisanEarnings ?? 0), 0);
    const grossRecorded = recorded.reduce((s, p) => s + p.paymentAmount, 0);

    return {
      totalOrders: payments.length,
      paidCount,
      awaitingCount,
      recordedCount: recorded.length,
      grossRecorded,
      totalCommission,
      totalArtisanPayout,
    };
  }, [payments]);

  const statusCounts = useMemo(
    () => ({
      all: payments.length,
      paid: payments.filter((p) => p.status === 'paid').length,
      awaiting_payment: payments.filter((p) => p.status === 'awaiting_payment').length,
      pending: payments.filter((p) => p.status === 'pending').length,
      cancelled: payments.filter((p) => p.status === 'cancelled' || p.status === 'failed').length,
    }),
    [payments]
  );

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      if (statusFilter === 'cancelled') {
        if (p.status !== 'cancelled' && p.status !== 'failed') return false;
      } else if (statusFilter !== 'all' && p.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        String(p.orderId).includes(q) ||
        (p.customerName ?? '').toLowerCase().includes(q) ||
        (p.reference ?? '').toLowerCase().includes(q) ||
        formatMethod(p.paymentMethod).toLowerCase().includes(q)
      );
    });
  }, [payments, statusFilter, search]);

  const filteredEarnings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return earnings.filter((e) => {
      if (!q) return true;
      return (
        String(e.orderId).includes(q) ||
        String(e.transactionId).includes(q) ||
        e.artisanName.toLowerCase().includes(q) ||
        e.productName.toLowerCase().includes(q)
      );
    });
  }, [earnings, search]);

  const activeListLength =
    tab === 'transactions' ? filteredPayments.length : filteredEarnings.length;
  const totalPages = Math.max(1, Math.ceil(activeListLength / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * PAGE_SIZE;

  const pagedPayments = filteredPayments.slice(startIndex, startIndex + PAGE_SIZE);
  const pagedEarnings = filteredEarnings.slice(startIndex, startIndex + PAGE_SIZE);

  function exportCsv() {
    const escapeCell = (val: string | number | null | undefined) => {
      const s = String(val ?? '');
      return `"${s.replaceAll('"', '""')}"`;
    };

    if (tab === 'transactions') {
      const header = [
        'Order ID',
        'Customer',
        'Payment Method',
        'Status',
        'Reference',
        'Amount',
        'Mode',
        'Rate (%)',
        'Platform Commission',
        'Artisan Earnings',
        'Date',
      ];
      const rows = filteredPayments.map((p) => [
        p.orderId,
        p.customerName ?? 'Unknown customer',
        formatMethod(p.paymentMethod),
        formatStatusLabel(p.status),
        p.reference ?? '',
        p.paymentAmount.toFixed(2),
        p.isSimulated == null ? 'Not recorded' : p.isSimulated ? 'Simulated' : 'Live',
        p.commissionRate ?? '',
        p.platformCommission != null ? p.platformCommission.toFixed(2) : '',
        p.artisanEarnings != null ? p.artisanEarnings.toFixed(2) : '',
        p.createdAt,
      ]);
      const csv = [header, ...rows].map((r) => r.map(escapeCell).join(',')).join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'payment-transactions.csv';
      a.click();
      URL.revokeObjectURL(url);
      return;
    }

    const header = [
      'Transaction ID',
      'Order ID',
      'Artisan',
      'Craft',
      'Gross Amount',
      'Rate (%)',
      'Platform Commission',
      'Artisan Earnings',
      'Recorded At',
    ];
    const rows = filteredEarnings.map((e) => [
      e.transactionId,
      e.orderId,
      e.artisanName,
      e.productName,
      e.grossAmount.toFixed(2),
      e.commissionRate,
      e.platformCommission.toFixed(2),
      e.artisanAmount.toFixed(2),
      e.createdAt,
    ]);
    const csv = [header, ...rows].map((r) => r.map(escapeCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'artisan-earnings.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6 font-sans">
      {/* 1. SUMMARY METRICS */}
      <section aria-label="Payment summary" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-abaca-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-ochre-200 bg-ochre-50 text-ochre-800">
              <CreditCard size={19} aria-hidden="true" />
            </span>
            <span className="rounded-full border border-abaca-200 bg-canvas px-2 py-0.5 font-sans tabular-nums text-[11px] font-bold text-charcoal-800">
              {summary.paidCount} paid
            </span>
          </div>
          <p className="mt-3 text-xs font-bold text-charcoal-600">Recent Orders</p>
          <p className="mt-1 font-sans tabular-nums text-2xl font-bold text-charcoal-900">
            {summary.totalOrders}
          </p>
          <p className="mt-1 text-[11px] text-abaca-700">
            {summary.awaitingCount} awaiting payment
          </p>
        </div>

        <div className="rounded-2xl border border-abaca-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-ochre-200 bg-ochre-50 text-ochre-800">
              <ReceiptText size={19} aria-hidden="true" />
            </span>
            <span className="text-[11px] font-bold text-ochre-800">Verified</span>
          </div>
          <p className="mt-3 text-xs font-bold text-charcoal-600">Recorded Transactions</p>
          <p className="mt-1 font-sans tabular-nums text-2xl font-bold text-charcoal-900">
            {summary.recordedCount}
          </p>
          <p className="mt-1 font-sans tabular-nums text-[11px] text-abaca-700">
            Gross: {peso.format(summary.grossRecorded)}
          </p>
        </div>

        <div className="rounded-2xl border border-abaca-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-crimson-200 bg-crimson-50 text-crimson-700">
              <Calculator size={19} aria-hidden="true" />
            </span>
            <span className="text-[11px] font-bold text-crimson-700">Platform Share</span>
          </div>
          <p className="mt-3 text-xs font-bold text-charcoal-600">Platform Commission</p>
          <p className="mt-1 font-sans tabular-nums text-2xl font-bold text-crimson-700">
            {peso.format(summary.totalCommission)}
          </p>
          <p className="mt-1 text-[11px] text-abaca-700">From recorded transactions</p>
        </div>

        <div className="rounded-2xl border border-abaca-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-ochre-300 bg-ochre-100 text-ochre-900">
              <HandCoins size={19} aria-hidden="true" />
            </span>
            <span className="text-[11px] font-bold text-ochre-900">Artisan Share</span>
          </div>
          <p className="mt-3 text-xs font-bold text-charcoal-600">Artisan Earnings</p>
          <p className="mt-1 font-sans tabular-nums text-2xl font-bold text-charcoal-900">
            {peso.format(summary.totalArtisanPayout)}
          </p>
          <p className="mt-1 text-[11px] text-abaca-700">Net credited to artisans</p>
        </div>
      </section>

      {/* AWAITING PAYMENT REMINDER BANNER */}
      {summary.awaitingCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ochre-300 bg-ochre-50/80 px-5 py-3.5 text-xs">
          <div className="flex items-center gap-2.5 text-charcoal-900">
            <Clock3 size={17} className="shrink-0 text-ochre-800" aria-hidden="true" />
            <p className="font-semibold">
              <strong>{summary.awaitingCount}</strong> order{summary.awaitingCount > 1 ? 's are' : ' is'} currently awaiting payment confirmation.
            </p>
          </div>
          <Link
            href="/admin/payments"
            className="inline-flex items-center gap-1.5 rounded-lg bg-crimson-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-crimson-700"
          >
            <CheckCircle2 size={13} aria-hidden="true" />
            <span>Open Payment Verification</span>
          </Link>
        </div>
      )}

      {/* 2. CONTROLS BAR: TABS + SEARCH + EXPORT */}
      <section className="rounded-2xl border border-abaca-200 bg-white p-4 shadow-xs sm:p-5 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* View Tabs */}
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Payment views">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'transactions'}
              onClick={() => {
                setTab('transactions');
                setPage(1);
              }}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold transition ${
                tab === 'transactions'
                  ? 'border-crimson-600 bg-crimson-600 text-white shadow-xs'
                  : 'border-abaca-200 bg-canvas text-charcoal-800 hover:border-ochre-400 hover:bg-ochre-50'
              }`}
            >
              <Wallet size={14} aria-hidden="true" />
              <span>Payment Transactions</span>
              <span
                className={`rounded-full px-1.5 py-0.5 font-sans tabular-nums text-[10px] ${
                  tab === 'transactions' ? 'bg-white/20 text-white' : 'bg-white text-abaca-700'
                }`}
              >
                {payments.length}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={tab === 'earnings'}
              onClick={() => {
                setTab('earnings');
                setPage(1);
              }}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold transition ${
                tab === 'earnings'
                  ? 'border-crimson-600 bg-crimson-600 text-white shadow-xs'
                  : 'border-abaca-200 bg-canvas text-charcoal-800 hover:border-ochre-400 hover:bg-ochre-50'
              }`}
            >
              <HandCoins size={14} aria-hidden="true" />
              <span>Artisan Earnings</span>
              <span
                className={`rounded-full px-1.5 py-0.5 font-sans tabular-nums text-[10px] ${
                  tab === 'earnings' ? 'bg-white/20 text-white' : 'bg-white text-abaca-700'
                }`}
              >
                {earnings.length}
              </span>
            </button>
          </div>

          {/* Search & Export */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative min-w-0 flex-1 sm:w-72">
              <Search
                size={15}
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-abaca-700"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder={
                  tab === 'transactions'
                    ? 'Search order #, customer, or ref...'
                    : 'Search artisan, craft, or order #...'
                }
                className="w-full rounded-xl border border-abaca-200 bg-canvas py-2 pl-9 pr-8 text-xs text-charcoal-900 outline-none transition placeholder:text-abaca-500 focus:border-ochre-600 focus:bg-white"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setPage(1);
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-abaca-700 hover:text-charcoal-900"
                >
                  <X size={13} aria-hidden="true" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-abaca-300 bg-white px-3.5 py-2 text-xs font-bold text-charcoal-800 transition hover:border-ochre-500 hover:bg-ochre-50"
            >
              <Download size={14} className="text-ochre-700" aria-hidden="true" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Status Pills (Transactions tab only) */}
        {tab === 'transactions' && (
          <div className="flex flex-wrap items-center gap-2 border-t border-abaca-100 pt-3">
            <span className="text-[11px] font-bold uppercase tracking-wider text-abaca-700">
              Filter status:
            </span>
            {(
              [
                { key: 'all', label: 'All' },
                { key: 'paid', label: 'Paid' },
                { key: 'awaiting_payment', label: 'Awaiting Payment' },
                { key: 'pending', label: 'Pending' },
                { key: 'cancelled', label: 'Cancelled / Failed' },
              ] as const
            ).map((opt) => {
              const active = statusFilter === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    setStatusFilter(opt.key);
                    setPage(1);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition ${
                    active
                      ? 'border-ochre-600 bg-ochre-100 text-ochre-950'
                      : 'border-abaca-200 bg-white text-charcoal-600 hover:border-ochre-400 hover:bg-canvas'
                  }`}
                >
                  <span>{opt.label}</span>
                  <span className="font-sans tabular-nums text-[10px] text-abaca-700">
                    {statusCounts[opt.key]}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. ACTIVE TABLE */}
      {tab === 'transactions' ? (
        <section className="overflow-hidden rounded-2xl border border-abaca-200 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-abaca-100 bg-canvas/60 px-5 py-4">
            <div>
              <h2 className="font-serif text-lg font-bold text-charcoal-900">
                Payment Transactions
              </h2>
              <p className="text-xs text-charcoal-500">
                Orders, payment references, commission rates, and net artisan payouts.
              </p>
            </div>
            <span className="text-xs text-abaca-700">
              Showing <strong className="text-charcoal-900">{filteredPayments.length}</strong> record
              {filteredPayments.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="overflow-x-auto touch-scroll">
            <table className="w-full min-w-[880px] text-left text-sm">
              <thead className="border-b border-abaca-200 bg-canvas text-[11px] font-bold uppercase tracking-wider text-abaca-700">
                <tr>
                  <th scope="col" className="px-4 py-3">Order &amp; Customer</th>
                  <th scope="col" className="px-4 py-3">Method &amp; Mode</th>
                  <th scope="col" className="px-4 py-3">Status</th>
                  <th scope="col" className="px-4 py-3">Reference</th>
                  <th scope="col" className="px-4 py-3 text-right">Payment</th>
                  <th scope="col" className="px-4 py-3 text-right">Commission</th>
                  <th scope="col" className="px-4 py-3 text-right">Artisan Net</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-abaca-100">
                {pagedPayments.map((payment) => (
                  <tr key={payment.orderId} className="align-top transition hover:bg-canvas/50">
                    <td className="px-4 py-3.5">
                      <p className="font-sans tabular-nums text-xs font-bold text-charcoal-900">
                        Order #{payment.orderId}
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-charcoal-700">
                        {payment.customerName ?? 'Unknown customer'}
                      </p>
                      <p className="mt-0.5 text-[11px] text-abaca-700">
                        {formatDate(payment.createdAt)}
                      </p>
                    </td>

                    <td className="px-4 py-3.5">
                      <p className="text-xs font-bold text-charcoal-900">
                        {formatMethod(payment.paymentMethod)}
                      </p>
                      <span className="mt-1 inline-block rounded-md border border-abaca-200 bg-canvas px-2 py-0.5 text-[10px] font-bold text-abaca-700">
                        {payment.isSimulated == null
                          ? 'Not recorded'
                          : payment.isSimulated
                          ? 'Simulated'
                          : 'Live'}
                      </span>
                    </td>

                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-bold ${statusStyle(
                          payment.status
                        )}`}
                      >
                        {formatStatusLabel(payment.status)}
                      </span>
                    </td>

                    <td className="max-w-44 break-all px-4 py-3.5 font-sans tabular-nums text-xs text-charcoal-700">
                      {payment.reference ?? '—'}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-sans tabular-nums text-sm font-bold text-charcoal-900">
                      {peso.format(payment.paymentAmount)}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-sans tabular-nums text-xs text-crimson-700">
                      <span className="font-bold">{formatAmount(payment.platformCommission)}</span>
                      {payment.commissionRate != null && (
                        <span className="block text-[10px] text-abaca-700">
                          ({payment.commissionRate}%)
                        </span>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-sans tabular-nums text-sm font-bold text-ochre-900">
                      {formatAmount(payment.artisanEarnings)}
                    </td>
                  </tr>
                ))}

                {pagedPayments.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center text-sm text-charcoal-500">
                      No payment transactions match your current filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <section className="overflow-hidden rounded-2xl border border-abaca-200 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-abaca-100 bg-canvas/60 px-5 py-4">
            <div>
              <h2 className="font-serif text-lg font-bold text-charcoal-900">
                Artisan Earnings Records
              </h2>
              <p className="text-xs text-charcoal-500">
                Per-item artisan payouts and platform commission breakdowns.
              </p>
            </div>
            <span className="text-xs text-abaca-700">
              Showing <strong className="text-charcoal-900">{filteredEarnings.length}</strong> record
              {filteredEarnings.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="overflow-x-auto touch-scroll">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="border-b border-abaca-200 bg-canvas text-[11px] font-bold uppercase tracking-wider text-abaca-700">
                <tr>
                  <th scope="col" className="px-4 py-3">Transaction &amp; Date</th>
                  <th scope="col" className="px-4 py-3">Artisan</th>
                  <th scope="col" className="px-4 py-3">Craft &amp; Order</th>
                  <th scope="col" className="px-4 py-3 text-right">Gross</th>
                  <th scope="col" className="px-4 py-3 text-right">Commission</th>
                  <th scope="col" className="px-4 py-3 text-right">Artisan Earnings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-abaca-100">
                {pagedEarnings.map((earning) => (
                  <tr key={earning.id} className="align-top transition hover:bg-canvas/50">
                    <td className="px-4 py-3.5">
                      <p className="font-sans tabular-nums text-xs font-bold text-charcoal-900">
                        TXN #{earning.transactionId}
                      </p>
                      <p className="mt-0.5 text-[11px] text-abaca-700">
                        {formatDate(earning.createdAt)}
                      </p>
                    </td>

                    <td className="px-4 py-3.5 text-xs font-bold text-charcoal-900">
                      {earning.artisanName}
                    </td>

                    <td className="px-4 py-3.5">
                      <p className="text-xs font-bold text-charcoal-900">{earning.productName}</p>
                      <p className="mt-0.5 font-sans tabular-nums text-[11px] text-abaca-700">
                        Order #{earning.orderId}
                      </p>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-sans tabular-nums text-xs font-semibold text-charcoal-800">
                      {peso.format(earning.grossAmount)}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-sans tabular-nums text-xs text-crimson-700">
                      <span className="font-bold">{peso.format(earning.platformCommission)}</span>
                      <span className="block text-[10px] text-abaca-700">
                        ({earning.commissionRate}%)
                      </span>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-sans tabular-nums text-sm font-bold text-ochre-900">
                      {peso.format(earning.artisanAmount)}
                    </td>
                  </tr>
                ))}

                {pagedEarnings.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-sm text-charcoal-500">
                      No artisan earnings match your search.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 4. PAGINATION */}
      {totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-abaca-200 bg-white px-5 py-3.5 text-xs shadow-xs">
          <p className="text-abaca-700">
            Page <strong className="font-sans tabular-nums text-charcoal-900">{safePage}</strong> of{' '}
            <strong className="font-sans tabular-nums text-charcoal-900">{totalPages}</strong>
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-abaca-300 bg-white px-3.5 py-1.5 font-bold text-charcoal-800 transition hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-lg border border-abaca-300 bg-white px-3.5 py-1.5 font-bold text-charcoal-800 transition hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
