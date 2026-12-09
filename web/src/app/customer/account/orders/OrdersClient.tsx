'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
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
  History,
  MapPin,
  MessageSquareQuote,
  Package,
  ReceiptText,
  Search,
  ShoppingBag,
  Ticket,
  Triangle,
  Truck,
  X,
} from 'lucide-react';
import TriangleRating from '@/components/TriangleRating';

export interface OrderItemRow {
  id: number;
  product_id?: number;
  name: string;
  image_path: string | null;
  qty: number;
  status: string;
  price: number;
  rating: number | null;
  shipment_status?: string | null;
  activity: Array<{ status: string; at: string; by?: string }>;
  purchase_type?: string;
  ticket_code?: string | null;
  selected_session?: {
    date: string;
    time_start: string;
    time_end: string;
    location?: string;
  } | null;
  selected_variant?: string | null;
  attendee_name?: string | null;
}

export interface OrderRow {
  id: number;
  status: string;
  method: string;
  total: number;
  created_at: string;
  items: OrderItemRow[];
}

type FilterKey =
  | 'all'
  | 'to_pay'
  | 'processing'
  | 'shipped'
  | 'completed'
  | 'to_review'
  | 'cancelled';

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'All Orders' },
  { key: 'to_pay', label: 'To Pay' },
  { key: 'processing', label: 'Processing' },
  { key: 'shipped', label: 'Shipped' },
  { key: 'completed', label: 'Completed' },
  { key: 'to_review', label: 'To Review' },
  { key: 'cancelled', label: 'Cancelled' },
];

const CANCELLATION_REASONS = [
  'Ordered by mistake',
  'Schedule conflict / Cannot attend workshop',
  'Need to change delivery address',
  'Found an alternative craft item',
  'Decided to purchase later',
  'Other reasons',
];

const PROCESSING_STATUSES = ['pending', 'accepted', 'processing', 'preparing'];
const REVIEW_STATUSES = ['received'];

const peso = (amount: number) =>
  `₱${Number(amount || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function isToReview(item: OrderItemRow) {
  return (
    REVIEW_STATUSES.includes(item.status) &&
    item.rating == null &&
    item.purchase_type !== 'workshop'
  );
}

function canConfirmReceipt(item: OrderItemRow) {
  return (
    item.purchase_type !== 'workshop' &&
    (item.status === 'shipped' ||
      item.status === 'delivered' ||
      item.shipment_status === 'delivered')
  );
}

function orderMatchesFilter(order: OrderRow, filter: FilterKey) {
  const items = order.items;

  switch (filter) {
    case 'to_pay':
      return (
        order.status === 'awaiting_payment' ||
        items.some((i) => i.status === 'awaiting_payment')
      );

    case 'processing':
      return (
        items.some((i) => PROCESSING_STATUSES.includes(i.status)) ||
        (!items.length && order.status === 'pending')
      );

    case 'shipped':
      return items.some((i) => i.status === 'shipped');

    case 'completed':
      return (
        ['completed', 'received', 'delivered'].includes(order.status) ||
        items.some((i) => REVIEW_STATUSES.includes(i.status))
      );

    case 'to_review':
      return items.some(isToReview);

    case 'cancelled':
      return (
        order.status === 'cancelled' ||
        items.some((i) => ['cancelled', 'rejected'].includes(i.status))
      );

    default:
      return true;
  }
}

function orderStatus(order: OrderRow) {
  if (order.status === 'cancelled') return 'Cancelled';
  if (order.status === 'awaiting_payment') return 'Awaiting Payment';
  if (order.items.some((i) => i.status === 'shipped')) return 'Shipped';
  if (order.items.some((i) => i.status === 'received')) return 'Received';
  if (order.items.some((i) => i.status === 'delivered')) return 'Delivered';
  if (order.items.some((i) => PROCESSING_STATUSES.includes(i.status))) {
    return 'Processing';
  }
  if (['completed', 'received'].includes(order.status)) return 'Completed';
  return order.status.replace(/_/g, ' ');
}

function statusStyle(status: string) {
  const value = status.toLowerCase();

  if (['completed', 'received', 'delivered', 'attended'].includes(value)) {
    return 'border-ochre-300 bg-ochre-100 text-ochre-900';
  }

  if (value === 'shipped') {
    return 'border-abaca-300 bg-charcoal-900 text-ochre-300';
  }

  if (['cancelled', 'rejected', 'no_show', 'no show'].includes(value)) {
    return 'border-crimson-200 bg-crimson-50 text-crimson-700';
  }

  if (value === 'awaiting payment') {
    return 'border-crimson-300 bg-crimson-50 text-crimson-800';
  }

  return 'border-ochre-200 bg-ochre-50 text-ochre-800';
}

function getOrderGuidance(order: OrderRow): { tone: 'crimson' | 'ochre' | 'neutral'; text: string } | null {
  if (order.status === 'awaiting_payment') {
    return {
      tone: 'crimson',
      text: 'Payment First required — complete your GCash payment so the artisan can begin preparing your order.',
    };
  }
  if (order.items.some(canConfirmReceipt)) {
    return {
      tone: 'ochre',
      text: 'Your parcel is on the way or delivered. Once you receive it, tap "Confirm Item Received".',
    };
  }
  if (order.items.some(isToReview)) {
    return {
      tone: 'ochre',
      text: 'Item received! Share a quick rating to support the artisan.',
    };
  }
  if (order.status === 'cancelled') {
    return {
      tone: 'neutral',
      text: 'This order was cancelled and will not be processed.',
    };
  }
  return null;
}

function formatPaymentMethod(method: string) {
  switch (method) {
    case 'gcash':
      return 'GCash (Payment First)';
    case 'free':
      return 'Free Workshop Pass';
    case 'cash_on_delivery':
      return 'Cash on Delivery';
    default:
      return method.replace(/_/g, ' ');
  }
}

function formatDate(date: string) {
  return new Date(date).toLocaleDateString('en-PH', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

function activityLabel(status: string) {
  const labels: Record<string, string> = {
    awaiting_payment: 'Awaiting GCash payment',
    pending: 'Order placed',
    accepted: 'Order accepted by the artisan',
    processing: 'Artisan is processing your order',
    preparing: 'Artisan is crafting / packing your item',
    ready_to_ship: 'Ready for courier pickup',
    created: 'Shipment booked',
    dropped_off: 'Parcel dropped off with courier',
    in_transit: 'Parcel is in transit',
    shipped: 'Handed over to courier',
    delivered: 'Courier marked parcel delivered',
    received: 'You confirmed receipt',
    cancelled: 'Order cancelled',
    rejected: 'Order declined',
    attended: 'Workshop attendance confirmed',
    no_show: 'Marked as no-show',
  };
  return labels[status] ?? status.replace(/_/g, ' ');
}

function formatActivityDate(date: string) {
  return new Date(date).toLocaleString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function getProductImage(imagePath: string | null | undefined) {
  if (!imagePath) return null;
  if (
    imagePath.startsWith('http://') ||
    imagePath.startsWith('https://') ||
    imagePath.startsWith('/')
  ) {
    return imagePath;
  }
  return `/${imagePath}`;
}

function getProgressStepIndex(item: OrderItemRow, orderStatusVal: string): number {
  if (orderStatusVal === 'cancelled' || ['cancelled', 'rejected'].includes(item.status)) {
    return -1;
  }
  if (orderStatusVal === 'awaiting_payment' || item.status === 'awaiting_payment') {
    return 0;
  }
  if (item.purchase_type === 'workshop') {
    if (item.status === 'attended') return 2;
    if (['accepted', 'processing', 'confirmed'].includes(item.status)) return 1;
    return 0;
  }
  if (item.status === 'received') return 3;
  if (item.status === 'shipped' || item.status === 'delivered' || item.shipment_status === 'delivered') return 2;
  if (['accepted', 'processing', 'preparing', 'ready_to_ship'].includes(item.status)) return 1;
  return 0;
}

// ---------------------------------------------------------------------------
// Subcomponents
// ---------------------------------------------------------------------------

function SummaryCard({
  label,
  helper,
  value,
  icon,
  active,
  onClick,
}: {
  label: string;
  helper: string;
  value: number;
  icon: ReactNode;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group rounded-2xl border p-4 text-left shadow-xs transition hover:-translate-y-0.5 hover:shadow-md ${
        active
          ? 'border-crimson-600 bg-ochre-50/70 ring-2 ring-crimson-500/15'
          : 'border-abaca-200 bg-white hover:border-ochre-400'
      }`}
    >
      <div className="flex items-center justify-between">
        <span
          className={`flex h-10 w-10 items-center justify-center rounded-xl transition ${
            active
              ? 'bg-crimson-600 text-white'
              : 'bg-ochre-50 text-ochre-800 group-hover:bg-ochre-100'
          }`}
        >
          {icon}
        </span>
        <span className="font-sans tabular-nums text-2xl font-bold tabular-nums text-charcoal-900">
          {value}
        </span>
      </div>
      <p className="mt-3 text-xs font-bold text-charcoal-900">{label}</p>
      <p className="mt-0.5 text-[11px] text-abaca-700">{helper}</p>
    </button>
  );
}

function ItemProgressBar({ item, orderStatusVal }: { item: OrderItemRow; orderStatusVal: string }) {
  const stepIndex = getProgressStepIndex(item, orderStatusVal);
  if (stepIndex < 0) return null;

  const steps =
    item.purchase_type === 'workshop'
      ? ['Booked', 'Confirmed', 'Attended']
      : ['Placed', 'Preparing', 'On the Way', 'Received'];

  return (
    <div className="mt-3 rounded-xl border border-abaca-100 bg-canvas px-3 py-2.5">
      <div className="flex items-center justify-between gap-2">
        {steps.map((stepLabel, idx) => {
          const completed = idx <= stepIndex;
          const isCurrent = idx === stepIndex;
          return (
            <div key={stepLabel} className="flex flex-1 items-center gap-1.5">
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                  completed
                    ? 'bg-crimson-600 text-white'
                    : 'border border-abaca-300 bg-white text-abaca-700'
                }`}
              >
                {completed ? <Check size={11} aria-hidden="true" /> : idx + 1}
              </span>
              <span
                className={`truncate text-[11px] ${
                  isCurrent
                    ? 'font-bold text-crimson-700'
                    : completed
                    ? 'font-semibold text-charcoal-800'
                    : 'text-abaca-700'
                }`}
              >
                {stepLabel}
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

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export default function OrdersClient({
  initial,
  targetReviewItemId,
  targetOrderId,
}: {
  initial: OrderRow[];
  targetReviewItemId: number | null;
  targetOrderId: number | null;
}) {
  const router = useRouter();

  const [rows, setRows] = useState(initial);
  const rowsRef = useRef(rows);
  const refreshPendingRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [reviewing, setReviewing] = useState<number | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [msg, setMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [filter, setFilter] = useState<FilterKey>('all');
  const [search, setSearch] = useState('');
  const [expandedOrders, setExpandedOrders] = useState<number[]>([]);
  const [expandedActivityIds, setExpandedActivityIds] = useState<number[]>([]);

  const [cancellingOrder, setCancellingOrder] = useState<OrderRow | null>(null);
  const [cancelReason, setCancelReason] = useState(CANCELLATION_REASONS[0]);
  const [customReason, setCustomReason] = useState('');

  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);

  useEffect(() => {
    setRows(initial);
    refreshPendingRef.current = false;
  }, [initial]);

  const shouldWatchFulfillment = rows.some((order) =>
    order.items.some(
      (item) =>
        item.purchase_type !== 'workshop' &&
        !['received', 'cancelled', 'rejected'].includes(item.status)
    )
  );

  useEffect(() => {
    if (!shouldWatchFulfillment) return;
    let active = true;
    let requestInFlight = false;

    async function checkFulfillmentProgress() {
      if (
        !active ||
        requestInFlight ||
        document.visibilityState !== 'visible' ||
        refreshPendingRef.current
      ) {
        return;
      }

      requestInFlight = true;
      try {
        const response = await fetch('/api/customer/account/orders/progress', {
          cache: 'no-store',
        });
        if (!response.ok) throw new Error(`Progress check failed with HTTP ${response.status}.`);
        const data = (await response.json()) as {
          items?: Array<{ id: number; status: string; shipment_status: string | null }>;
        };
        if (!Array.isArray(data.items)) {
          throw new Error('Progress check returned an invalid response.');
        }

        const latestById = new Map(data.items.map((item) => [item.id, item]));
        const hasChanged = rowsRef.current.some((order) =>
          order.items.some((item) => {
            const latest = latestById.get(item.id);
            return (
              latest !== undefined &&
              (latest.status !== item.status ||
                latest.shipment_status !== (item.shipment_status ?? null))
            );
          })
        );

        if (hasChanged) {
          refreshPendingRef.current = true;
          router.refresh();
        }
      } catch (error) {
        console.error('[customer-orders] failed to check fulfillment progress:', error);
      } finally {
        requestInFlight = false;
      }
    }

    const interval = window.setInterval(() => void checkFulfillmentProgress(), 10_000);
    const checkWhenVisible = () => {
      if (document.visibilityState === 'visible') void checkFulfillmentProgress();
    };
    window.addEventListener('focus', checkWhenVisible);
    document.addEventListener('visibilitychange', checkWhenVisible);
    void checkFulfillmentProgress();

    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener('focus', checkWhenVisible);
      document.removeEventListener('visibilitychange', checkWhenVisible);
    };
  }, [router, shouldWatchFulfillment]);

  // Automatically open the review form requested by the dashboard.
  useEffect(() => {
    if (!targetReviewItemId || !targetOrderId) return;

    const order = rows.find((r) => r.id === targetOrderId);
    const item = order?.items.find((i) => i.id === targetReviewItemId);

    if (!order || !item || !isToReview(item)) return;

    setReviewing(item.id);
    setRating(5);
    setComment('');

    setExpandedOrders((previous) =>
      previous.includes(order.id) ? previous : [...previous, order.id]
    );

    requestAnimationFrame(() => {
      document
        .getElementById(`item-${item.id}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }, [rows, targetReviewItemId, targetOrderId]);

  // Live order counts per filter & summary card.
  const counts = useMemo(() => {
    const allItems = rows.flatMap((r) => r.items);
    return {
      all: rows.length,
      to_pay: rows.filter((r) => orderMatchesFilter(r, 'to_pay')).length,
      processing: rows.filter((r) => orderMatchesFilter(r, 'processing')).length,
      shipped: rows.filter((r) => orderMatchesFilter(r, 'shipped')).length,
      completed: rows.filter((r) => orderMatchesFilter(r, 'completed')).length,
      to_review: rows.filter((r) => orderMatchesFilter(r, 'to_review')).length,
      to_review_items: allItems.filter(isToReview).length,
      cancelled: rows.filter((r) => orderMatchesFilter(r, 'cancelled')).length,
    };
  }, [rows]);

  // Filter and search.
  const filteredOrders = useMemo(() => {
    const term = search.trim().toLowerCase();

    return rows.filter((order) => {
      if (!orderMatchesFilter(order, filter)) return false;
      if (!term) return true;

      return (
        String(order.id).includes(term) ||
        order.items.some((item) => item.name.toLowerCase().includes(term))
      );
    });
  }, [rows, filter, search]);

  function toggleExpanded(orderId: number) {
    setExpandedOrders((previous) =>
      previous.includes(orderId)
        ? previous.filter((id) => id !== orderId)
        : [...previous, orderId]
    );
  }

  function toggleActivity(itemId: number) {
    setExpandedActivityIds((previous) =>
      previous.includes(itemId)
        ? previous.filter((id) => id !== itemId)
        : [...previous, itemId]
    );
  }

  async function receive(itemId: number) {
    setBusy(true);
    setMsg(null);

    try {
      const res = await fetch(`/api/orders/item/${itemId}/receive`, {
        method: 'POST',
      });

      const data = await res.json();

      if (!res.ok || data.status !== 'success') {
        setMsg({
          type: 'error',
          text: data.message || 'Could not confirm item receipt.',
        });
        return;
      }

      setRows((previous) =>
        previous.map((order) => ({
          ...order,
          items: order.items.map((item) =>
            item.id === itemId ? { ...item, status: 'received' } : item
          ),
        }))
      );

      setMsg({
        type: 'success',
        text: 'Item marked as received. You can now leave a review.',
      });

      router.refresh();
    } catch {
      setMsg({
        type: 'error',
        text: 'Network error while confirming receipt.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function submitReview(itemId: number) {
    setBusy(true);
    setMsg(null);

    try {
      const res = await fetch(`/api/orders/item/${itemId}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating, comment }),
      });

      const data = await res.json();

      if (!res.ok || data.status !== 'success') {
        setMsg({
          type: 'error',
          text: data.message ?? 'Review failed.',
        });
        return;
      }

      setRows((previous) =>
        previous.map((order) => ({
          ...order,
          items: order.items.map((item) =>
            item.id === itemId ? { ...item, rating } : item
          ),
        }))
      );

      setReviewing(null);
      setComment('');

      setMsg({
        type: 'success',
        text: 'Thank you! Your review has been submitted successfully.',
      });
    } catch {
      setMsg({
        type: 'error',
        text: 'Network error while submitting your review.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmCancel() {
    if (!cancellingOrder) return;

    setBusy(true);
    setMsg(null);

    const finalReason =
      cancelReason === 'Other reasons' && customReason.trim()
        ? customReason.trim()
        : cancelReason;

    try {
      const res = await fetch('/api/orders/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          order_id: cancellingOrder.id,
          reason: finalReason,
        }),
      });

      const data = await res.json();

      if (!res.ok || data.status !== 'success') {
        setMsg({
          type: 'error',
          text: data.message || 'Could not cancel order.',
        });
        return;
      }

      setRows((previous) =>
        previous.map((order) =>
          order.id === cancellingOrder.id
            ? {
                ...order,
                status: 'cancelled',
                items: order.items.map((item) => ({
                  ...item,
                  status: 'cancelled',
                })),
              }
            : order
        )
      );

      setCancellingOrder(null);
      setCustomReason('');

      setMsg({
        type: 'success',
        text: `Order #${cancellingOrder.id} has been cancelled successfully.`,
      });

      router.refresh();
    } catch {
      setMsg({
        type: 'error',
        text: 'Network error while attempting cancellation.',
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-7 font-sans">
      {/* PAGE HEADER */}
      <section className="relative overflow-hidden rounded-2xl border border-[#E8DCCB] bg-white p-6 shadow-sm sm:p-8">
        <div
          aria-hidden="true"
          className="absolute -right-10 -top-12 h-48 w-48 rounded-full bg-[#F8EEDC] opacity-70"
        />
        <div
          aria-hidden="true"
          className="absolute -right-2 bottom-0 h-24 w-24 rounded-full border-[14px] border-[#F3E5CD] opacity-50"
        />

        <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#80500D]">
              Customer Account · Orders
            </p>
            <h1 className="mt-2 font-serif text-3xl font-bold text-[#3D3028] sm:text-4xl">
              My Orders &amp; Purchases
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#71675F]">
              Track your handcrafted orders, finish awaiting GCash payments, confirm deliveries, and view official receipts.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/customer/browse"
              className="inline-flex items-center gap-2 rounded-lg bg-[#8B0000] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#6F0000]"
            >
              <span>Explore Crafts</span>
            </Link>

            <Link
              href="/customer/account/bookings"
              className="inline-flex items-center gap-2 rounded-lg border border-[#D6B56D] bg-white px-5 py-2.5 text-xs font-bold text-[#8B0000] transition hover:bg-[#FFF5E4]"
            >
              <CalendarDays size={14} aria-hidden="true" />
              <span>My Workshops</span>
            </Link>
          </div>
        </div>
      </section>

      {/* STATUS MESSAGE */}
      {msg && (
        <div
          role="status"
          className={`flex items-start gap-3 rounded-xl border p-4 text-sm font-medium ${
            msg.type === 'success'
              ? 'border-ochre-300 bg-ochre-50 text-ochre-900'
              : 'border-crimson-200 bg-crimson-50 text-crimson-800'
          }`}
        >
          <span className="mt-0.5 shrink-0">
            {msg.type === 'success' ? (
              <CheckCircle2 size={18} aria-hidden="true" />
            ) : (
              <AlertTriangle size={18} aria-hidden="true" />
            )}
          </span>
          <p className="flex-1">{msg.text}</p>
          <button
            type="button"
            onClick={() => setMsg(null)}
            className="rounded p-0.5 font-bold hover:bg-black/5"
            aria-label="Dismiss message"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* AWAITING PAYMENT ALERT BANNER */}
      {counts.to_pay > 0 && filter !== 'to_pay' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-crimson-200 bg-crimson-50/70 px-4 py-3.5 text-xs sm:px-5">
          <div className="flex items-center gap-2.5 text-crimson-800">
            <CreditCard size={18} className="shrink-0 text-crimson-700" aria-hidden="true" />
            <p className="font-semibold">
              You have <strong>{counts.to_pay}</strong> order{counts.to_pay > 1 ? 's' : ''} waiting for GCash payment before preparation begins.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setFilter('to_pay')}
            className="inline-flex items-center gap-1 rounded-lg bg-crimson-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-crimson-700"
          >
            <span>View To Pay</span>
          </button>
        </div>
      )}

      {/* ORDER OVERVIEW (Interactive Click-to-Filter Cards) */}
      <section>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-serif text-xl font-bold text-charcoal-900">
              Order Overview
            </h2>
            <p className="mt-0.5 text-xs text-charcoal-500">
              Tap any card below to filter your orders by stage.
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

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <SummaryCard
            label="Total Orders"
            helper="All placed purchases"
            value={counts.all}
            icon={<ShoppingBag size={19} aria-hidden="true" />}
            active={filter === 'all'}
            onClick={() => setFilter('all')}
          />
          <SummaryCard
            label="Processing"
            helper="Being crafted or packed"
            value={counts.processing}
            icon={<Package size={19} aria-hidden="true" />}
            active={filter === 'processing'}
            onClick={() => setFilter(filter === 'processing' ? 'all' : 'processing')}
          />
          <SummaryCard
            label="On the Way"
            helper="With courier for delivery"
            value={counts.shipped}
            icon={<Truck size={19} aria-hidden="true" />}
            active={filter === 'shipped'}
            onClick={() => setFilter(filter === 'shipped' ? 'all' : 'shipped')}
          />
          <SummaryCard
            label="Items to Review"
            helper="Share your feedback"
            value={counts.to_review_items}
            icon={<Triangle size={19} aria-hidden="true" />}
            active={filter === 'to_review'}
            onClick={() => setFilter(filter === 'to_review' ? 'all' : 'to_review')}
          />
        </div>
      </section>

      {/* PURCHASE HISTORY & FILTERS */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-serif text-xl font-bold text-charcoal-900">
              Your Purchase History
            </h2>
            <p className="mt-0.5 text-xs text-charcoal-500">
              Search by order number or craft name, track progress, and download receipts.
            </p>
          </div>

          <p className="text-xs text-abaca-700">
            Showing <strong className="text-charcoal-900">{filteredOrders.length}</strong> of{' '}
            {rows.length} order{rows.length === 1 ? '' : 's'}
          </p>
        </div>

        {/* SEARCH BAR */}
        <div className="relative">
          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-abaca-700">
            <Search size={17} aria-hidden="true" />
          </span>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by order number (e.g. 42) or product name..."
            className="w-full rounded-xl border border-abaca-200 bg-white py-3 pl-11 pr-10 text-sm text-charcoal-900 outline-none transition placeholder:text-abaca-500 focus:border-ochre-600 focus:ring-2 focus:ring-ochre-500/20"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-abaca-700 hover:bg-canvas hover:text-charcoal-900"
            >
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </div>

        {/* FILTER TABS WITH LIVE COUNTS */}
        <div className="flex gap-2 overflow-x-auto pb-1 touch-scroll">
          {FILTERS.map((item) => {
            const active = filter === item.key;
            const tabCount = counts[item.key];

            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setFilter(item.key)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-bold transition ${
                  active
                    ? 'border-crimson-600 bg-crimson-600 text-white shadow-xs'
                    : 'border-abaca-200 bg-white text-charcoal-700 hover:border-ochre-400 hover:bg-ochre-50'
                }`}
              >
                <span>{item.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 font-sans tabular-nums text-[10px] ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-canvas text-abaca-700'
                  }`}
                >
                  {tabCount}
                </span>
              </button>
            );
          })}
        </div>

        {(search || filter !== 'all') && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setFilter('all');
              }}
              className="text-xs font-bold text-crimson-700 hover:underline"
            >
              Reset search &amp; filters
            </button>
          </div>
        )}

        {/* ORDER CARDS */}
        {filteredOrders.length > 0 ? (
          <div className="space-y-4">
            {filteredOrders.map((order) => {
              const canCancel =
                order.status === 'pending' || order.status === 'awaiting_payment';
              const isAwaitingPayment = order.status === 'awaiting_payment';
              const hasWorkshop = order.items.some(
                (item) => item.purchase_type === 'workshop' || item.ticket_code
              );
              const expanded = expandedOrders.includes(order.id);
              const status = orderStatus(order);
              const guidance = getOrderGuidance(order);

              const primaryItem = order.items[0];
              const orderName = primaryItem
                ? order.items.length > 1
                  ? `${primaryItem.name} + ${order.items.length - 1} more item${order.items.length - 1 > 1 ? 's' : ''}`
                  : primaryItem.name
                : 'Order details';
              const productImage = getProductImage(primaryItem?.image_path);

              return (
                <article
                  key={order.id}
                  className={`overflow-hidden rounded-2xl border bg-white shadow-xs transition hover:shadow-md ${
                    targetOrderId === order.id && targetReviewItemId
                      ? 'border-ochre-500 ring-2 ring-ochre-400/30'
                      : 'border-abaca-200'
                  }`}
                >
                  {/* ORDER HEADER */}
                  <div className="border-b border-abaca-100 bg-canvas/70 p-4 sm:p-5">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 items-center gap-4">
                        <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-abaca-200 bg-ecru sm:h-20 sm:w-20">
                          {productImage ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={productImage}
                              alt={orderName}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-ochre-700">
                              <Package size={28} aria-hidden="true" />
                            </div>
                          )}
                        </div>

                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md border border-abaca-300 bg-white px-2 py-0.5 font-sans tabular-nums text-[11px] font-bold text-charcoal-800">
                              Order #{order.id}
                            </span>

                            {hasWorkshop && (
                              <span className="rounded-full border border-ochre-300 bg-ochre-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-ochre-900">
                                Cultural Workshop
                              </span>
                            )}
                          </div>

                          <h3 className="break-words text-base font-bold text-charcoal-900">
                            {orderName}
                          </h3>

                          <p className="text-xs text-abaca-700">
                            {formatDate(order.created_at)} · {formatPaymentMethod(order.method)} ·{' '}
                            {order.items.length} item{order.items.length === 1 ? '' : 's'}
                          </p>
                        </div>
                      </div>

                      {/* STATUS BADGE & QUICK ACTIONS */}
                      <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                        <span
                          className={`rounded-full border px-3 py-1.5 text-[11px] font-bold uppercase tracking-wide ${statusStyle(status)}`}
                        >
                          {status}
                        </span>

                        {isAwaitingPayment && order.method === 'gcash' && (
                          <Link
                            href={`/payment/gcash/${order.id}`}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-crimson-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-crimson-700"
                          >
                            <CreditCard size={13} aria-hidden="true" />
                            <span>Pay Now (GCash)</span>
                          </Link>
                        )}

                        <Link
                          href={`/order/receipt/${order.id}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-abaca-300 bg-white px-3 py-2 text-xs font-bold text-charcoal-800 transition hover:border-ochre-500 hover:bg-ochre-50"
                        >
                          <ReceiptText size={13} className="text-ochre-700" aria-hidden="true" />
                          <span>{hasWorkshop ? 'Receipt & Ticket' : 'Receipt'}</span>
                        </Link>

                        {canCancel && (
                          <button
                            type="button"
                            onClick={() => setCancellingOrder(order)}
                            className="rounded-lg border border-crimson-200 bg-white px-3 py-2 text-xs font-bold text-crimson-700 transition hover:bg-crimson-50"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>

                    {/* PLAIN-LANGUAGE GUIDANCE */}
                    {guidance && (
                      <div
                        className={`mt-3 rounded-xl border px-3.5 py-2 text-xs font-medium ${
                          guidance.tone === 'crimson'
                            ? 'border-crimson-200 bg-crimson-50/70 text-crimson-800'
                            : guidance.tone === 'ochre'
                            ? 'border-ochre-200 bg-ochre-50/80 text-ochre-900'
                            : 'border-abaca-200 bg-white text-charcoal-600'
                        }`}
                      >
                        {guidance.text}
                      </div>
                    )}
                  </div>

                  {/* PURCHASED ITEMS */}
                  <div className="divide-y divide-abaca-100 px-4 sm:px-5">
                    {order.items.map((item) => {
                      const isBundle = item.purchase_type === 'bundle';
                      const isWorkshop = item.purchase_type === 'workshop';
                      const needsReview = isToReview(item);
                      const isReviewing = reviewing === item.id;
                      const showActivity = expandedActivityIds.includes(item.id);

                      return (
                        <div
                          key={item.id}
                          id={`item-${item.id}`}
                          className="scroll-mt-24 py-4"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-sm font-bold text-charcoal-900">
                                  {item.name}
                                </p>

                                {isBundle && (
                                  <span className="rounded-full border border-ochre-300 bg-ochre-50 px-2 py-0.5 text-[10px] font-bold text-ochre-900">
                                    Craft + Workshop Bundle
                                  </span>
                                )}

                                {isWorkshop && (
                                  <span className="rounded-full border border-ochre-300 bg-ochre-50 px-2 py-0.5 text-[10px] font-bold text-ochre-900">
                                    Workshop Pass
                                  </span>
                                )}
                              </div>

                              <p className="mt-1 text-xs text-abaca-700">
                                Qty: <strong className="text-charcoal-800">{item.qty}</strong>
                                {item.selected_variant ? ` · ${item.selected_variant}` : ''}
                              </p>

                              {item.ticket_code && (
                                <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-ochre-200 bg-ochre-50 px-2.5 py-1 font-sans tabular-nums text-[11px] font-bold text-ochre-900">
                                  <Ticket size={13} aria-hidden="true" />
                                  <span>{item.ticket_code}</span>
                                </p>
                              )}

                              {item.attendee_name && (
                                <p className="mt-1 text-xs text-charcoal-600">
                                  Attendee: <strong className="text-charcoal-900">{item.attendee_name}</strong>
                                </p>
                              )}
                            </div>

                            <div className="shrink-0 text-right">
                              <p className="font-sans tabular-nums text-sm font-bold text-crimson-700">
                                {peso(item.price * item.qty)}
                              </p>
                              {item.qty > 1 && (
                                <p className="mt-0.5 font-sans tabular-nums text-[11px] text-abaca-700">
                                  {item.qty} × {peso(item.price)}
                                </p>
                              )}
                            </div>
                          </div>

                          {/* VISUAL PROGRESS BAR */}
                          <ItemProgressBar item={item} orderStatusVal={order.status} />

                          {/* WORKSHOP SESSION DETAILS */}
                          {item.selected_session && (
                            <div className="mt-3 rounded-xl border border-ochre-200 bg-ochre-50/70 p-3 text-xs">
                              <p className="text-[10px] font-bold uppercase tracking-wider text-ochre-900">
                                Scheduled Workshop Session
                              </p>
                              <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-charcoal-800">
                                <span className="inline-flex items-center gap-1 font-semibold">
                                  <CalendarDays size={13} className="text-ochre-700" aria-hidden="true" />
                                  {item.selected_session.date}
                                </span>
                                <span className="inline-flex items-center gap-1 text-charcoal-600">
                                  <Clock3 size={13} className="text-ochre-700" aria-hidden="true" />
                                  {item.selected_session.time_start} – {item.selected_session.time_end}
                                </span>
                                {item.selected_session.location && (
                                  <span className="inline-flex items-center gap-1 text-charcoal-600">
                                    <MapPin size={13} className="text-ochre-700" aria-hidden="true" />
                                    {item.selected_session.location}
                                  </span>
                                )}
                              </div>
                              <Link
                                href={`/order/receipt/${order.id}#ticket-${item.id}`}
                                className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-crimson-700 hover:underline"
                              >
                                <span>Open Booking Receipt &amp; Map</span>
                              </Link>
                            </div>
                          )}

                          {/* ITEM ACTIONS & ACTIVITY TOGGLE */}
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              {canConfirmReceipt(item) && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => receive(item.id)}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-crimson-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-crimson-700 disabled:opacity-50"
                                >
                                  <Check size={14} aria-hidden="true" />
                                  <span>{busy ? 'Please wait...' : 'Confirm Item Received'}</span>
                                </button>
                              )}

                              {needsReview && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReviewing(item.id);
                                    setRating(5);
                                    setComment('');
                                  }}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-ochre-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-ochre-700"
                                >
                                  <MessageSquareQuote size={14} aria-hidden="true" />
                                  <span>Leave a Review</span>
                                </button>
                              )}

                              {item.rating != null && (
                                <span className="inline-flex items-center gap-1.5 rounded-lg border border-ochre-300 bg-ochre-50 px-3 py-1.5 text-xs font-bold text-ochre-900">
                                  <TriangleRating value={item.rating} size={11} />
                                  <span>Reviewed</span>
                                </span>
                              )}

                              <span
                                className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-bold capitalize ${statusStyle(
                                  item.status.replace(/_/g, ' ')
                                )}`}
                              >
                                {item.status.replace(/_/g, ' ')}
                              </span>
                            </div>

                            {item.activity.length > 0 && (
                              <button
                                type="button"
                                onClick={() => toggleActivity(item.id)}
                                aria-expanded={showActivity}
                                className="inline-flex items-center gap-1 rounded-lg border border-abaca-200 bg-canvas px-2.5 py-1.5 text-[11px] font-bold text-charcoal-700 transition hover:border-ochre-400 hover:bg-ochre-50"
                              >
                                <History size={12} className="text-ochre-700" aria-hidden="true" />
                                <span>{showActivity ? 'Hide Activity' : `Track Activity (${item.activity.length})`}</span>
                                {showActivity ? (
                                  <ChevronUp size={13} aria-hidden="true" />
                                ) : (
                                  <ChevronDown size={13} aria-hidden="true" />
                                )}
                              </button>
                            )}
                          </div>

                          {/* REVIEW FORM */}
                          {isReviewing && (
                            <div className="mt-4 rounded-xl border border-ochre-300 bg-ochre-50/50 p-4">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <h4 className="text-sm font-bold text-charcoal-900">
                                    Review this item
                                  </h4>
                                  <p className="mt-0.5 text-xs text-charcoal-500">
                                    Share your experience with {item.name}.
                                  </p>
                                </div>

                                <span className="rounded-full border border-ochre-300 bg-white px-2.5 py-1 font-sans tabular-nums text-[10px] font-bold text-ochre-900">
                                  ORDER #{order.id}
                                </span>
                              </div>

                              <p className="mb-2 mt-4 text-xs font-bold text-charcoal-800">
                                Your rating
                              </p>

                              <div className="flex gap-2">
                                <TriangleRating value={rating} size={24} onChange={setRating} />
                              </div>

                              <textarea
                                value={comment}
                                onChange={(e) => setComment(e.target.value)}
                                rows={3}
                                placeholder="Tell us what you liked about this craft or your experience with the artisan..."
                                className="mt-3 w-full resize-y rounded-xl border border-abaca-300 bg-white p-3 text-sm text-charcoal-900 outline-none placeholder:text-abaca-500 focus:border-ochre-600 focus:ring-2 focus:ring-ochre-500/20"
                              />

                              <div className="mt-3 flex flex-wrap justify-end gap-2">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => setReviewing(null)}
                                  className="rounded-lg border border-abaca-300 bg-white px-4 py-2 text-xs font-bold text-charcoal-700 hover:bg-canvas"
                                >
                                  Cancel
                                </button>

                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => submitReview(item.id)}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-crimson-600 px-5 py-2 text-xs font-bold text-white transition hover:bg-crimson-700 disabled:opacity-50"
                                >
                                  <span>{busy ? 'Submitting...' : 'Submit Review'}</span>
                                </button>
                              </div>
                            </div>
                          )}

                          {/* COLLAPSIBLE ORDER ACTIVITY TIMELINE */}
                          {showActivity && item.activity.length > 0 && (
                            <div className="mt-3 rounded-xl border border-abaca-200 bg-canvas p-4">
                              <h4 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-charcoal-800">
                                <Clock3 size={13} className="text-ochre-700" aria-hidden="true" />
                                <span>Activity Timeline</span>
                              </h4>
                              <ol className="mt-3 space-y-2.5">
                                {item.activity.map((event, index) => (
                                  <li
                                    key={`${event.status}-${event.at}-${index}`}
                                    className="flex gap-3"
                                  >
                                    <span
                                      aria-hidden="true"
                                      className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
                                        index === item.activity.length - 1
                                          ? 'bg-crimson-600 ring-4 ring-crimson-100'
                                          : 'bg-abaca-300'
                                      }`}
                                    />
                                    <div className="min-w-0">
                                      <p className="text-xs font-bold text-charcoal-900">
                                        {activityLabel(event.status)}
                                      </p>
                                      <time
                                        dateTime={event.at}
                                        className="mt-0.5 block text-[11px] text-abaca-700"
                                      >
                                        {formatActivityDate(event.at)}
                                      </time>
                                    </div>
                                  </li>
                                ))}
                              </ol>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* ORDER FOOTER */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-abaca-200 bg-canvas/60 px-4 py-3.5 sm:px-5">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-abaca-700">
                        Total Order Amount
                      </p>
                      <p className="mt-0.5 font-sans tabular-nums text-lg font-bold text-crimson-700 sm:text-xl">
                        {peso(order.total)}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleExpanded(order.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-abaca-300 bg-white px-4 py-2 text-xs font-bold text-charcoal-800 transition hover:border-ochre-500 hover:bg-ochre-50"
                    >
                      {expanded ? (
                        <>
                          <span>Hide Order Info</span>
                          <ChevronUp size={14} aria-hidden="true" />
                        </>
                      ) : (
                        <>
                          <span>Order Info</span>
                          <ChevronDown size={14} aria-hidden="true" />
                        </>
                      )}
                    </button>
                  </div>

                  {/* EXPANDED DETAILS */}
                  {expanded && (
                    <div className="border-t border-abaca-200 bg-ecru/50 p-4 sm:p-5">
                      <h4 className="text-[11px] font-bold uppercase tracking-wider text-abaca-700">
                        Order Summary Information
                      </h4>

                      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="rounded-xl border border-abaca-200 bg-white p-3">
                          <p className="text-[11px] text-abaca-700">Order Number</p>
                          <p className="mt-1 font-sans tabular-nums text-sm font-bold text-charcoal-900">
                            #{order.id}
                          </p>
                        </div>

                        <div className="rounded-xl border border-abaca-200 bg-white p-3">
                          <p className="text-[11px] text-abaca-700">Payment Method</p>
                          <p className="mt-1 text-sm font-bold text-charcoal-900">
                            {formatPaymentMethod(order.method)}
                          </p>
                        </div>

                        <div className="rounded-xl border border-abaca-200 bg-white p-3">
                          <p className="text-[11px] text-abaca-700">Date Ordered</p>
                          <p className="mt-1 text-sm font-bold text-charcoal-900">
                            {formatDate(order.created_at)}
                          </p>
                        </div>

                        <div className="rounded-xl border border-abaca-200 bg-white p-3">
                          <p className="text-[11px] text-abaca-700">Items Included</p>
                          <p className="mt-1 text-sm font-bold text-charcoal-900">
                            {order.items.length} item{order.items.length === 1 ? '' : 's'}
                          </p>
                        </div>
                      </div>

                      <Link
                        href={`/order/receipt/${order.id}`}
                        className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-crimson-700 hover:underline"
                      >
                        <span>View Printable Official Receipt</span>
                      </Link>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-abaca-300 bg-white px-5 py-14 text-center">
            <div className="flex justify-center text-ochre-700">
              <Package size={40} aria-hidden="true" />
            </div>
            <h3 className="mt-4 font-serif text-xl font-bold text-charcoal-900">
              No orders found
            </h3>
            <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-charcoal-500">
              {search || filter !== 'all'
                ? 'We could not find any orders matching your search or selected filter.'
                : 'You have not placed any orders yet. Discover handmade crafts and cultural experiences from local Indigenous artisans.'}
            </p>

            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {(search || filter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setFilter('all');
                  }}
                  className="rounded-lg border border-abaca-300 bg-white px-4 py-2 text-xs font-bold text-charcoal-800 hover:bg-canvas"
                >
                  Clear Filters
                </button>
              )}

              <Link
                href="/customer/browse"
                className="inline-flex items-center gap-1.5 rounded-lg bg-crimson-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-crimson-700"
              >
                <span>Browse Crafts</span>
              </Link>
            </div>
          </div>
        )}
      </section>

      {/* CANCELLATION MODAL */}
      {cancellingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-abaca-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-crimson-50 text-crimson-700">
                <AlertTriangle size={20} aria-hidden="true" />
              </span>

              <div>
                <h3 className="font-serif text-lg font-bold text-charcoal-900">
                  Cancel Order #{cancellingOrder.id}?
                </h3>
                <p className="text-xs text-abaca-700">
                  Please confirm your cancellation.
                </p>
              </div>
            </div>

            <p className="mt-4 text-xs leading-relaxed text-charcoal-600">
              Are you sure you want to cancel this order? Any reserved stock or
              workshop seats may be released back to other buyers.
            </p>

            <div className="mt-5">
              <label
                htmlFor="cancel-reason"
                className="mb-2 block text-xs font-bold text-charcoal-800"
              >
                Reason for cancellation
              </label>

              <select
                id="cancel-reason"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="w-full rounded-xl border border-abaca-300 bg-canvas p-3 text-xs text-charcoal-900 outline-none focus:border-ochre-600"
              >
                {CANCELLATION_REASONS.map((reason) => (
                  <option key={reason} value={reason}>
                    {reason}
                  </option>
                ))}
              </select>
            </div>

            {cancelReason === 'Other reasons' && (
              <textarea
                value={customReason}
                onChange={(e) => setCustomReason(e.target.value)}
                placeholder="Please describe your reason..."
                rows={3}
                className="mt-3 w-full rounded-xl border border-abaca-300 p-3 text-xs text-charcoal-900 outline-none focus:border-ochre-600"
              />
            )}

            <div className="mt-6 flex justify-end gap-2 border-t border-abaca-100 pt-4">
              <button
                type="button"
                disabled={busy}
                onClick={() => setCancellingOrder(null)}
                className="rounded-lg border border-abaca-300 bg-white px-4 py-2.5 text-xs font-bold text-charcoal-800 hover:bg-canvas"
              >
                Keep Order
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmCancel}
                className="rounded-lg bg-crimson-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-crimson-700 disabled:opacity-50"
              >
                {busy ? 'Cancelling...' : 'Confirm Cancellation'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
