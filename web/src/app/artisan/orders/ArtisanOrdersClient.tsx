'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock3,
  CreditCard,
  MapPin,
  MessageSquareText,
  Package,
  Printer,
  Search,
  Ticket,
  Truck,
  UserRound,
  X,
} from 'lucide-react';

interface Row {
  item_id: number;
  order_id: number;
  product_name: string;
  quantity: number;
  price: number;
  variant: string | null;
  customer: string;
  payment: string;
  status: string;
  purchase_type: string;
  tracking_number: string | null;
  attendee_name?: string | null;
  attendee_for?: string | null;
  created_at?: string | null;
  shipping_address?: string | null;
  notes?: string | null;
}

const NEXT_STATUS: Record<string, Array<{ value: string; label: string }>> = {
  pending: [
    { value: 'preparing', label: 'Start Preparing' },
    { value: 'cancelled', label: 'Cancel' },
  ],
  paid: [
    { value: 'preparing', label: 'Start Preparing' },
    { value: 'cancelled', label: 'Cancel' },
  ],
  preparing: [
    { value: 'ready_to_ship', label: 'Ready to Ship' },
    { value: 'cancelled', label: 'Cancel' },
  ],
  ready_to_ship: [{ value: 'cancelled', label: 'Cancel' }],
  shipped: [],
  awaiting_payment: [],
  received: [],
  cancelled: [],
  no_show: [],
};

const STATUS_LABEL: Record<string, string> = {
  awaiting_payment: 'Awaiting Payment',
  pending: 'New Order',
  paid: 'Paid · Ready',
  preparing: 'Preparing Craft',
  ready_to_ship: 'Ready to Ship',
  shipped: 'Shipped',
  delivered: 'Delivered',
  received: 'Completed',
  cancelled: 'Cancelled',
  no_show: 'No Show',
};

const STATUS_STYLE: Record<string, string> = {
  pending: 'border-ochre-300 bg-ochre-50 text-ochre-900',
  paid: 'border-ochre-300 bg-ochre-100 text-ochre-900',
  preparing: 'border-abaca-300 bg-ecru text-charcoal-900',
  ready_to_ship: 'border-ochre-400 bg-ochre-50 text-ochre-950',
  shipped: 'border-charcoal-800 bg-charcoal-900 text-ochre-300',
  delivered: 'border-ochre-300 bg-ochre-100 text-ochre-900',
  received: 'border-ochre-300 bg-ochre-100 text-ochre-900',
  cancelled: 'border-crimson-200 bg-crimson-50 text-crimson-700',
  awaiting_payment: 'border-crimson-200 bg-crimson-50 text-crimson-800',
  no_show: 'border-crimson-200 bg-crimson-50 text-crimson-700',
};

const NEEDS_ATTENTION_STATUSES = ['pending', 'paid', 'preparing', 'ready_to_ship'];

type Filter = 'all' | 'needs_action' | 'shipping' | 'completed' | 'cancelled';

const peso = (amount: number) =>
  `₱${Number(amount || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function formatPaymentMethod(method: string) {
  switch (method) {
    case 'gcash':
      return 'GCash';
    case 'free':
      return 'Free Workshop';
    case 'cash_on_delivery':
      return 'Cash on Delivery';
    default:
      return method.replace(/_/g, ' ');
  }
}

function formatDate(date?: string | null) {
  if (!date) return null;
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function getNextStepHint(row: Row): string | null {
  if (row.status === 'awaiting_payment') {
    return 'Waiting for the customer to complete GCash payment before you prepare this item.';
  }
  if (row.status === 'pending' || row.status === 'paid') {
    return 'Next step: Tap "Start Preparing" when you begin crafting or packing this order.';
  }
  if (row.status === 'preparing') {
    return 'Next step: Tap "Ready to Ship" once the parcel is packed and ready for J&T pickup.';
  }
  if (row.status === 'ready_to_ship' && !row.tracking_number) {
    return 'Next step: Book a J&T shipment to generate a tracking number and printable waybill.';
  }
  if (row.status === 'ready_to_ship' && row.tracking_number) {
    return 'Waybill ready — tap "Mark as Shipped" once you hand the parcel to J&T Express.';
  }
  if (row.status === 'shipped') {
    return 'Parcel is in transit. Order completes once the customer confirms receipt.';
  }
  return null;
}

function getFulfillmentStep(row: Row): number {
  if (row.status === 'cancelled' || row.status === 'no_show' || row.status === 'awaiting_payment') {
    return -1;
  }
  if (row.status === 'received' || row.status === 'delivered') return 4;
  if (row.status === 'shipped') return 3;
  if (row.status === 'ready_to_ship') return 2;
  if (row.status === 'preparing') return 1;
  return 0;
}

function FulfillmentProgressBar({ row }: { row: Row }) {
  const stepIndex = getFulfillmentStep(row);
  if (stepIndex < 0) return null;

  const steps = ['Received', 'Preparing', 'Ready', 'Shipped', 'Completed'];

  return (
    <div className="mt-3 rounded-xl border border-abaca-100 bg-canvas px-3 py-2.5">
      <div className="flex items-center justify-between gap-2">
        {steps.map((label, idx) => {
          const done = idx <= stepIndex;
          const isCurrent = idx === stepIndex;
          return (
            <div key={label} className="flex flex-1 items-center gap-1.5">
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold tabular-nums ${
                  done
                    ? 'bg-crimson-600 text-white'
                    : 'border border-abaca-300 bg-white text-abaca-700'
                }`}
              >
                {done ? <Check size={11} aria-hidden="true" /> : idx + 1}
              </span>
              <span
                className={`truncate text-[11px] ${
                  isCurrent
                    ? 'font-bold text-crimson-700'
                    : done
                    ? 'font-semibold text-charcoal-800'
                    : 'text-abaca-700'
                }`}
              >
                {label}
              </span>
              {idx < steps.length - 1 && (
                <span
                  aria-hidden="true"
                  className={`hidden h-0.5 flex-1 rounded-full sm:block ${
                    idx < stepIndex ? 'bg-crimson-600' : 'bg-abaca-200'
                  }`}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function ArtisanOrdersClient({ initial }: { initial: Row[] }) {
  const router = useRouter();
  const [rows, setRows] = useState(initial);
  const [savingItemId, setSavingItemId] = useState<number | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<number | null>(null);
  const [expandedIds, setExpandedIds] = useState<number[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const counts = useMemo(
    () => ({
      all: rows.length,
      needs_action: rows.filter((row) => NEEDS_ATTENTION_STATUSES.includes(row.status)).length,
      shipping: rows.filter((row) => ['ready_to_ship', 'shipped'].includes(row.status)).length,
      completed: rows.filter((row) => ['received', 'delivered'].includes(row.status)).length,
      cancelled: rows.filter((row) => row.status === 'cancelled').length,
    }),
    [rows]
  );

  const filteredRows = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesFilter =
        filter === 'all' ||
        (filter === 'needs_action' && NEEDS_ATTENTION_STATUSES.includes(row.status)) ||
        (filter === 'shipping' && ['ready_to_ship', 'shipped'].includes(row.status)) ||
        (filter === 'completed' && ['received', 'delivered'].includes(row.status)) ||
        (filter === 'cancelled' && row.status === 'cancelled');

      const matchesQuery =
        !normalizedQuery ||
        [row.product_name, row.customer, row.order_id.toString(), row.tracking_number ?? ''].some(
          (value) => value.toLowerCase().includes(normalizedQuery)
        );
      return matchesFilter && matchesQuery;
    });
  }, [filter, query, rows]);

  function toggleDetails(itemId: number) {
    setExpandedIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    );
  }

  async function setStatus(itemId: number, status: string) {
    setSavingItemId(itemId);
    setFeedback(null);
    try {
      const response = await fetch(`/api/artisan/orders/${itemId}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (!response.ok) {
        throw new Error('The order status could not be updated. Please try again.');
      }
      setRows((currentRows) =>
        currentRows.map((row) => (row.item_id === itemId ? { ...row, status } : row))
      );
      setConfirmCancelId(null);
      setFeedback({
        type: 'success',
        text: `Order item updated to "${STATUS_LABEL[status] ?? status.replace(/_/g, ' ')}".`,
      });
      router.refresh();
    } catch (cause) {
      console.error('[artisan-orders] failed to update order status:', cause);
      setFeedback({
        type: 'error',
        text:
          cause instanceof Error
            ? cause.message
            : 'The order status could not be updated. Please try again.',
      });
    } finally {
      setSavingItemId(null);
    }
  }

  return (
    <div className="mt-6 space-y-6 font-sans">
      {/* 1. CLICKABLE FULFILLMENT SUMMARY CARDS */}
      <section aria-label="Order summary" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-serif text-lg font-bold text-charcoal-900">
              Fulfillment Overview
            </h2>
            <p className="text-xs text-abaca-700">
              Tap any card below to filter orders by stage.
            </p>
          </div>
          {filter !== 'all' && (
            <button
              type="button"
              onClick={() => setFilter('all')}
              className="text-xs font-bold text-crimson-700 hover:underline"
            >
              Show all orders
            </button>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              key: 'all' as const,
              label: 'All Orders',
              value: counts.all,
              note: 'Across your shop',
              Icon: Package,
            },
            {
              key: 'needs_action' as const,
              label: 'Needs Action',
              value: counts.needs_action,
              note: 'Ready to prepare or pack',
              Icon: Clock3,
            },
            {
              key: 'shipping' as const,
              label: 'Ready & Shipping',
              value: counts.shipping,
              note: 'J&T booking or in transit',
              Icon: Truck,
            },
            {
              key: 'completed' as const,
              label: 'Completed',
              value: counts.completed,
              note: 'Received by customers',
              Icon: CheckCircle2,
            },
          ].map(({ key, label, value, note, Icon }) => {
            const active = filter === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(filter === key && key !== 'all' ? 'all' : key)}
                aria-pressed={active}
                className={`group rounded-2xl border p-4 text-left shadow-xs transition hover:-translate-y-0.5 hover:shadow-md ${
                  active
                    ? 'border-crimson-600 bg-ochre-50/70 ring-2 ring-crimson-500/15'
                    : 'border-abaca-200 bg-white hover:border-ochre-400'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <span
                    className={`flex h-10 w-10 items-center justify-center rounded-xl transition ${
                      active
                        ? 'bg-crimson-600 text-white'
                        : 'bg-ochre-50 text-ochre-800 group-hover:bg-ochre-100'
                    }`}
                  >
                    <Icon size={19} aria-hidden="true" />
                  </span>
                  <span className="font-sans text-2xl font-bold tabular-nums text-charcoal-900">
                    {value}
                  </span>
                </div>
                <p className="mt-3 text-xs font-bold text-charcoal-900">{label}</p>
                <p className="mt-0.5 text-[11px] text-abaca-700">{note}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. SEARCH & FILTER TABS */}
      <section aria-label="Order list" className="space-y-4">
        <div className="space-y-3 rounded-2xl border border-abaca-200 bg-white p-4 shadow-xs sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-serif text-xl font-bold text-charcoal-900">Your Orders</h2>
              <p className="mt-0.5 text-xs text-abaca-700">
                Showing <strong className="font-sans tabular-nums text-charcoal-900">{filteredRows.length}</strong> of{' '}
                <span className="font-sans tabular-nums">{rows.length}</span> order
                {rows.length === 1 ? '' : 's'}
              </p>
            </div>

            <div className="relative w-full sm:max-w-xs">
              <Search
                size={16}
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-abaca-700"
              />
              <input
                className="w-full rounded-xl border border-abaca-200 bg-canvas py-2.5 pl-10 pr-9 text-xs text-charcoal-900 outline-none transition placeholder:text-abaca-500 focus:border-ochre-600 focus:bg-white"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search craft, customer, order #, tracking..."
                aria-label="Search orders"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-abaca-700 hover:text-charcoal-900"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2 border-t border-abaca-100 pt-3">
            {(
              [
                { key: 'all', label: 'All' },
                { key: 'needs_action', label: 'Needs Action' },
                { key: 'shipping', label: 'Ready & Shipping' },
                { key: 'completed', label: 'Completed' },
                { key: 'cancelled', label: 'Cancelled' },
              ] as const
            ).map((tab) => {
              const active = filter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilter(tab.key)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                    active
                      ? 'border-crimson-600 bg-crimson-600 text-white shadow-xs'
                      : 'border-abaca-200 bg-white text-charcoal-700 hover:border-ochre-400 hover:bg-ochre-50'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-sans text-[10px] tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-canvas text-abaca-700'
                    }`}
                  >
                    {counts[tab.key]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* FEEDBACK BANNER */}
        {feedback && (
          <div
            role={feedback.type === 'error' ? 'alert' : 'status'}
            className={`flex items-start gap-3 rounded-xl border p-4 text-xs font-semibold sm:text-sm ${
              feedback.type === 'success'
                ? 'border-ochre-300 bg-ochre-50 text-ochre-900'
                : 'border-crimson-200 bg-crimson-50 text-crimson-800'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
            ) : (
              <AlertTriangle size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
            )}
            <p className="flex-1">{feedback.text}</p>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Dismiss message"
              className="rounded p-0.5 hover:bg-black/5"
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>
        )}

        {/* 3. ORDER CARDS */}
        {filteredRows.map((r) => {
          const nextStatuses = NEXT_STATUS[r.status] ?? [];
          const regularNextStatuses = nextStatuses.filter((s) => s.value !== 'cancelled');
          const canCancel = nextStatuses.some((s) => s.value === 'cancelled');
          const isConfirmingCancel = confirmCancelId === r.item_id;
          const isExpanded = expandedIds.includes(r.item_id);
          const nextHint = getNextStepHint(r);
          const orderDate = formatDate(r.created_at);
          const lineTotal = Number(r.price) * r.quantity;

          return (
            <article
              key={r.item_id}
              className="overflow-hidden rounded-2xl border border-abaca-200 bg-white shadow-xs transition hover:border-ochre-400 hover:shadow-md"
            >
              <div className="p-4 sm:p-5">
                {/* Top Row: Order # / Title / Price / Status */}
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="flex min-w-0 items-start gap-3.5">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-ochre-200 bg-ochre-50 text-ochre-800">
                      {r.purchase_type === 'workshop' ? (
                        <Ticket size={20} aria-hidden="true" />
                      ) : (
                        <Package size={20} aria-hidden="true" />
                      )}
                    </span>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md border border-abaca-300 bg-canvas px-2 py-0.5 font-sans text-[11px] font-bold tabular-nums text-charcoal-800">
                          Order #{r.order_id}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                            STATUS_STYLE[r.status] ??
                            'border-abaca-200 bg-canvas text-charcoal-700'
                          }`}
                        >
                          {STATUS_LABEL[r.status] ?? r.status.replace(/_/g, ' ')}
                        </span>
                        {orderDate && (
                          <span className="text-[11px] text-abaca-700">{orderDate}</span>
                        )}
                      </div>

                      <h3 className="text-base font-bold text-charcoal-900">{r.product_name}</h3>

                      <p className="text-xs text-charcoal-600">
                        Qty: <strong className="font-sans tabular-nums">{r.quantity}</strong>
                        {r.variant ? ` · ${r.variant}` : ''}
                        {' · '}
                        <span className="font-sans font-bold tabular-nums text-crimson-700">
                          {peso(lineTotal)}
                        </span>
                        {r.quantity > 1 && (
                          <span className="font-sans text-[11px] tabular-nums text-abaca-700">
                            {' '}
                            ({r.quantity} × {peso(r.price)})
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  {/* Customer & Payment Info */}
                  <div className="grid gap-2 rounded-xl border border-abaca-100 bg-canvas px-3.5 py-2.5 text-xs sm:grid-cols-2 lg:min-w-[300px]">
                    <div className="flex min-w-0 items-center gap-2">
                      <UserRound size={14} aria-hidden="true" className="shrink-0 text-ochre-700" />
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-abaca-700">
                          Customer
                        </p>
                        <p className="truncate font-bold text-charcoal-900">{r.customer}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <CreditCard size={14} aria-hidden="true" className="shrink-0 text-ochre-700" />
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-abaca-700">
                          Payment
                        </p>
                        <p className="font-bold text-charcoal-900">
                          {formatPaymentMethod(r.payment)}
                        </p>
                      </div>
                    </div>

                    {r.purchase_type === 'workshop' && (
                      <div className="flex min-w-0 items-center gap-2 sm:col-span-2">
                        <CalendarDays
                          size={14}
                          aria-hidden="true"
                          className="shrink-0 text-ochre-700"
                        />
                        <span className="truncate text-charcoal-700">
                          Attendee:{' '}
                          <strong className="font-bold text-charcoal-900">
                            {r.attendee_name ?? 'Not provided'}
                          </strong>
                          {r.attendee_for === 'others' && ' · Guest / Group'}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Visual Fulfillment Stepper */}
                <FulfillmentProgressBar row={r} />

                {/* Next Step Hint */}
                {nextHint && (
                  <p className="mt-3 rounded-xl border border-ochre-200 bg-ochre-50/70 px-3.5 py-2 text-xs font-semibold text-ochre-950">
                    {nextHint}
                  </p>
                )}

                {/* Collapsible Delivery Address & Notes */}
                {isExpanded && (
                  <div className="mt-3 grid gap-3 rounded-xl border border-abaca-200 bg-ecru/50 p-3.5 text-xs sm:grid-cols-2">
                    <div>
                      <p className="flex items-center gap-1.5 font-bold text-charcoal-900">
                        <MapPin size={13} className="text-crimson-700" aria-hidden="true" />
                        <span>Delivery Destination</span>
                      </p>
                      <p className="mt-1 whitespace-pre-line leading-relaxed text-charcoal-700">
                        {r.shipping_address || 'No shipping address recorded.'}
                      </p>
                    </div>
                    <div>
                      <p className="flex items-center gap-1.5 font-bold text-charcoal-900">
                        <MessageSquareText size={13} className="text-ochre-700" aria-hidden="true" />
                        <span>Customer Notes</span>
                      </p>
                      <p className="mt-1 leading-relaxed text-charcoal-700">
                        {r.notes ? `“${r.notes}”` : 'No special instructions left by the customer.'}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Action Footer */}
              <div className="flex flex-col gap-3 border-t border-abaca-100 bg-canvas/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div className="flex flex-wrap items-center gap-2.5">
                  {r.tracking_number && (
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-ochre-300 bg-white px-2.5 py-1 text-xs font-semibold text-charcoal-800">
                      <Truck size={14} aria-hidden="true" className="text-ochre-700" />
                      <span>Tracking:</span>
                      <span className="font-sans font-bold tabular-nums text-crimson-700">
                        {r.tracking_number}
                      </span>
                    </span>
                  )}

                  {(r.shipping_address || r.notes) && (
                    <button
                      type="button"
                      onClick={() => toggleDetails(r.item_id)}
                      aria-expanded={isExpanded}
                      className="inline-flex items-center gap-1 rounded-lg border border-abaca-300 bg-white px-3 py-1.5 text-xs font-bold text-charcoal-800 transition hover:border-ochre-500 hover:bg-ochre-50"
                    >
                      <span>{isExpanded ? 'Hide Address & Notes' : 'Address & Notes'}</span>
                      {isExpanded ? (
                        <ChevronUp size={13} aria-hidden="true" />
                      ) : (
                        <ChevronDown size={13} aria-hidden="true" />
                      )}
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {r.purchase_type !== 'workshop' &&
                    r.status === 'ready_to_ship' &&
                    !r.tracking_number && (
                      <Link
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-crimson-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-crimson-700"
                        href={`/artisan/orders/${r.item_id}/ship`}
                        prefetch={true}
                      >
                        <Truck size={14} aria-hidden="true" />
                        <span>Ship with J&amp;T</span>
                      </Link>
                    )}

                  {r.tracking_number && (
                    <Link
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-abaca-300 bg-white px-3.5 py-2 text-xs font-bold text-charcoal-800 transition hover:border-ochre-500 hover:bg-ochre-50"
                      href={`/artisan/orders/${r.item_id}/waybill`}
                      target="_blank"
                    >
                      <Printer size={14} className="text-ochre-700" aria-hidden="true" />
                      <span>Waybill</span>
                    </Link>
                  )}

                  {r.status === 'ready_to_ship' && r.tracking_number && (
                    <button
                      type="button"
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-crimson-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-crimson-700 disabled:opacity-50"
                      disabled={savingItemId === r.item_id}
                      onClick={() => void setStatus(r.item_id, 'shipped')}
                    >
                      <Truck size={14} aria-hidden="true" />
                      <span>{savingItemId === r.item_id ? 'Saving…' : 'Mark as Shipped'}</span>
                    </button>
                  )}

                  {regularNextStatuses.map((status) => (
                    <button
                      key={status.value}
                      type="button"
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-crimson-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-crimson-700 disabled:opacity-50"
                      disabled={savingItemId === r.item_id}
                      onClick={() => void setStatus(r.item_id, status.value)}
                    >
                      <Check size={14} aria-hidden="true" />
                      <span>{savingItemId === r.item_id ? 'Saving…' : status.label}</span>
                    </button>
                  ))}

                  {canCancel &&
                    (isConfirmingCancel ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={savingItemId === r.item_id}
                          onClick={() => void setStatus(r.item_id, 'cancelled')}
                          className="min-h-10 rounded-xl bg-crimson-700 px-3 py-2 text-xs font-bold text-white transition hover:bg-crimson-800 disabled:opacity-50"
                        >
                          {savingItemId === r.item_id ? 'Cancelling…' : 'Confirm Cancel'}
                        </button>
                        <button
                          type="button"
                          disabled={savingItemId === r.item_id}
                          onClick={() => setConfirmCancelId(null)}
                          className="min-h-10 rounded-xl border border-abaca-300 bg-white px-3 py-2 text-xs font-bold text-charcoal-800 hover:bg-canvas"
                        >
                          Keep
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={savingItemId === r.item_id}
                        onClick={() => setConfirmCancelId(r.item_id)}
                        className="min-h-10 rounded-xl border border-crimson-200 bg-white px-3.5 py-2 text-xs font-bold text-crimson-700 transition hover:bg-crimson-50 disabled:opacity-50"
                      >
                        Cancel
                      </button>
                    ))}
                </div>
              </div>
            </article>
          );
        })}

        {rows.length === 0 && (
          <div className="rounded-2xl border border-dashed border-abaca-300 bg-white px-6 py-12 text-center shadow-xs">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-ochre-200 bg-ochre-50 text-ochre-800">
              <Package size={24} aria-hidden="true" />
            </span>
            <h3 className="mt-4 font-serif text-xl font-bold text-charcoal-900">
              Your next order starts with a creation
            </h3>
            <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-charcoal-500 sm:text-sm">
              Add a handcrafted piece to your shop so patrons can discover and order your work.
            </p>
            <Link
              href="/artisan/products/new"
              className="mt-5 inline-flex items-center justify-center rounded-xl bg-crimson-600 px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-crimson-700"
            >
              Add a Creation
            </Link>
          </div>
        )}

        {rows.length > 0 && filteredRows.length === 0 && (
          <div className="rounded-2xl border border-dashed border-abaca-300 bg-white px-6 py-10 text-center">
            <Search size={22} aria-hidden="true" className="mx-auto text-ochre-700" />
            <h3 className="mt-3 font-serif text-lg font-bold text-charcoal-900">
              No matching orders
            </h3>
            <p className="mt-1 text-xs text-charcoal-500">
              Try another search term or choose a different status tab.
            </p>
            <button
              type="button"
              className="mt-4 rounded-xl border border-abaca-300 bg-white px-4 py-2 text-xs font-bold text-charcoal-800 hover:bg-canvas"
              onClick={() => {
                setQuery('');
                setFilter('all');
              }}
            >
              Show All Orders
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
