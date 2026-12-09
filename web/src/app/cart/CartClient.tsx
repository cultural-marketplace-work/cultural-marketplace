'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/Toast';
import {
  AlertTriangle,
  BookOpen,
  CalendarDays,
  CheckSquare,
  Clock3,
  Eye,
  Minus,
  Package,
  Plus,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';

export interface CartRow {
  id: number;
  product_id: number;
  quantity: number;
  name: string;
  price: number;
  variant: string | null;
  purchase_type: string;
  session?: {
    date?: string;
    time_start?: string;
    time_end?: string;
    location?: string;
  } | null;
  image_path?: string | null;
  attendee_name?: string | null;
  attendee_for?: string | null;
}

// Last removed row, kept in memory so Undo can restore it without re-fetching.
let lastRemoved: CartRow | null = null;

type CartApiItem = {
  id: number;
  product_id: number;
  quantity: number;
  purchase_type: string;
  selected_variant?: string | null;
  selected_session?: CartRow['session'];
  attendee_name?: string | null;
  attendee_for?: string | null;
  product?: {
    name?: string | null;
    price?: number | string | null;
    tutorial_price?: number | string | null;
    tutorial_fee_type?: string | null;
    image_path?: string | null;
    variations_data?: Array<{
      typeLabel: string;
      name: string;
      price?: number | string | null;
    }> | null;
  } | null;
};

type BasketFilter = 'all' | 'product' | 'workshop';

const peso = (amount: number) =>
  `₱${Number(amount || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export default function CartClient({ initialItems }: { initialItems: CartRow[] }) {
  const router = useRouter();
  const [items, setItems] = useState<CartRow[]>(initialItems);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(() => new Set());
  const [filter, setFilter] = useState<BasketFilter>('all');
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  // Real-time synchronization so newly added products appear immediately
  useEffect(() => {
    let mounted = true;
    async function syncCart() {
      try {
        const res = await fetch('/api/cart');
        const data = (await res.json()) as {
          status?: string;
          cart?: CartApiItem[];
        };

        if (mounted && data.status === 'success' && Array.isArray(data.cart)) {
          const mapped: CartRow[] = data.cart.map((i: CartApiItem) => {
            let itemPrice = Number(i.product?.price ?? 0);
            if (i.purchase_type === 'workshop') {
              itemPrice =
                i.product?.tutorial_fee_type === 'free'
                  ? 0
                  : Number(i.product?.tutorial_price ?? i.product?.price ?? 0);
            } else if (i.selected_variant && i.product?.variations_data) {
              const v = i.product.variations_data.find(
                (x) => `${x.typeLabel}: ${x.name}` === i.selected_variant
              );
              if (v && Number(v.price) > 0) itemPrice += Number(v.price);
            }
            return {
              id: i.id,
              product_id: i.product_id,
              quantity: i.quantity,
              name: i.product?.name ?? 'Unknown product',
              price: itemPrice,
              variant: i.selected_variant ?? null,
              purchase_type: i.purchase_type,
              session: i.selected_session,
              image_path: i.product?.image_path ?? null,
              attendee_name: i.attendee_name ?? null,
              attendee_for: i.attendee_for ?? null,
            };
          });
          setItems(mapped);
          setSelectedIds((prev) => {
            const next = new Set<number>();
            mapped.forEach((m) => {
              if (prev.has(m.id)) next.add(m.id);
            });
            return next;
          });
        }
      } catch {
        // Fallback silently to initialItems
      }
    }
    syncCart();
    return () => {
      mounted = false;
    };
  }, []);

  const counts = useMemo(() => {
    const crafts = items.filter((i) => i.purchase_type !== 'workshop').length;
    const workshops = items.filter((i) => i.purchase_type === 'workshop').length;
    const totalUnits = items.reduce((s, i) => s + i.quantity, 0);
    return { all: items.length, crafts, workshops, totalUnits };
  }, [items]);

  const visibleItems = useMemo(() => {
    if (filter === 'workshop') return items.filter((i) => i.purchase_type === 'workshop');
    if (filter === 'product') return items.filter((i) => i.purchase_type !== 'workshop');
    return items;
  }, [items, filter]);

  const isAllSelected = items.length > 0 && selectedIds.size === items.length;
  const selectedItems = items.filter((i) => selectedIds.has(i.id));
  const selectedTotal = selectedItems.reduce((s, i) => s + i.price * i.quantity, 0);

  function toggleItem(id: number) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    if (isAllSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(items.map((i) => i.id)));
    }
  }

  async function updateQty(id: number, quantity: number) {
    setBusy(true);
    setItems((list) => list.map((i) => (i.id === id ? { ...i, quantity } : i)));
    await fetch(`/api/cart/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quantity }),
    });
    setBusy(false);
    router.refresh();
  }

  async function remove(id: number) {
    const removed = items.find((i) => i.id === id);
    setBusy(true);
    setItems((list) => list.filter((i) => i.id !== id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    await fetch(`/api/cart/${id}`, { method: 'DELETE' });
    setBusy(false);
    lastRemoved = removed ?? null;
    router.refresh();
    if (removed) {
      toast.success('Removed from basket', { label: 'Undo', onClick: undoRemove });
    }
  }

  async function undoRemove() {
    const removed = lastRemoved;
    if (!removed) return;
    lastRemoved = null;
    setBusy(true);
    const res = await fetch('/api/cart', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        product_id: removed.product_id,
        purchase_type: removed.purchase_type,
        quantity: removed.quantity,
        selected_variant: removed.variant,
        selected_session: removed.session ?? null,
      }),
    });
    const data = await res.json();
    setBusy(false);
    if (data.status === 'success') {
      toast.success('Restored to your basket');
      router.refresh();
    } else {
      toast.error(data.message || 'Could not restore the item.');
    }
  }

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-abaca-300 bg-white px-5 py-14 text-center font-sans">
        <div className="flex justify-center text-ochre-700">
          <ShoppingCart size={40} aria-hidden="true" />
        </div>
        <h2 className="mt-4 font-serif text-xl font-bold text-charcoal-900">
          Your basket is empty
        </h2>
        <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-charcoal-500">
          Explore handmade crafts and cultural workshop sessions from local Agusan del Sur artisans.
        </p>
        <Link
          className="mt-5 inline-flex min-h-10 items-center justify-center rounded-lg bg-crimson-600 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-crimson-700"
          href="/customer/browse"
        >
          Browse Crafts
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 font-sans">
      {/* BASKET OVERVIEW CARDS (Aligned with Orders Overview) */}
      <section>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-serif text-xl font-bold text-charcoal-900">Basket Overview</h2>
            <p className="mt-0.5 text-xs text-charcoal-500">
              Tap a card below to filter items or check your selected checkout total.
            </p>
          </div>
          {filter !== 'all' && (
            <button
              type="button"
              onClick={() => setFilter('all')}
              className="text-xs font-bold text-crimson-700 hover:underline"
            >
              Show all items
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`group rounded-2xl border p-4 text-left shadow-xs transition hover:-translate-y-0.5 hover:shadow-md ${
              filter === 'all'
                ? 'border-crimson-600 bg-ochre-50/70 ring-2 ring-crimson-500/15'
                : 'border-abaca-200 bg-white hover:border-ochre-400'
            }`}
          >
            <div className="flex items-center justify-between">
              <span
                className={`flex h-10 w-10 items-center justify-center rounded-xl transition ${
                  filter === 'all'
                    ? 'bg-crimson-600 text-white'
                    : 'bg-ochre-50 text-ochre-800 group-hover:bg-ochre-100'
                }`}
              >
                <ShoppingBag size={19} aria-hidden="true" />
              </span>
              <span className="font-sans text-2xl font-bold tabular-nums text-charcoal-900">
                {counts.all}
              </span>
            </div>
            <p className="mt-3 text-xs font-bold text-charcoal-900">All Items</p>
            <p className="mt-0.5 text-[11px] text-abaca-700">
              {counts.totalUnits} total unit{counts.totalUnits === 1 ? '' : 's'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setFilter(filter === 'product' ? 'all' : 'product')}
            className={`group rounded-2xl border p-4 text-left shadow-xs transition hover:-translate-y-0.5 hover:shadow-md ${
              filter === 'product'
                ? 'border-crimson-600 bg-ochre-50/70 ring-2 ring-crimson-500/15'
                : 'border-abaca-200 bg-white hover:border-ochre-400'
            }`}
          >
            <div className="flex items-center justify-between">
              <span
                className={`flex h-10 w-10 items-center justify-center rounded-xl transition ${
                  filter === 'product'
                    ? 'bg-crimson-600 text-white'
                    : 'bg-ochre-50 text-ochre-800 group-hover:bg-ochre-100'
                }`}
              >
                <Package size={19} aria-hidden="true" />
              </span>
              <span className="font-sans text-2xl font-bold tabular-nums text-charcoal-900">
                {counts.crafts}
              </span>
            </div>
            <p className="mt-3 text-xs font-bold text-charcoal-900">Handcrafted Crafts</p>
            <p className="mt-0.5 text-[11px] text-abaca-700">Physical items</p>
          </button>

          <button
            type="button"
            onClick={() => setFilter(filter === 'workshop' ? 'all' : 'workshop')}
            className={`group rounded-2xl border p-4 text-left shadow-xs transition hover:-translate-y-0.5 hover:shadow-md ${
              filter === 'workshop'
                ? 'border-crimson-600 bg-ochre-50/70 ring-2 ring-crimson-500/15'
                : 'border-abaca-200 bg-white hover:border-ochre-400'
            }`}
          >
            <div className="flex items-center justify-between">
              <span
                className={`flex h-10 w-10 items-center justify-center rounded-xl transition ${
                  filter === 'workshop'
                    ? 'bg-crimson-600 text-white'
                    : 'bg-ochre-50 text-ochre-800 group-hover:bg-ochre-100'
                }`}
              >
                <BookOpen size={19} aria-hidden="true" />
              </span>
              <span className="font-sans text-2xl font-bold tabular-nums text-charcoal-900">
                {counts.workshops}
              </span>
            </div>
            <p className="mt-3 text-xs font-bold text-charcoal-900">Workshop Passes</p>
            <p className="mt-0.5 text-[11px] text-abaca-700">Scheduled sessions</p>
          </button>

          <div className="rounded-2xl border border-abaca-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-ochre-50 text-ochre-800">
                <CheckSquare size={19} aria-hidden="true" />
              </span>
              <span className="font-sans text-2xl font-bold tabular-nums text-crimson-700">
                {selectedIds.size}
              </span>
            </div>
            <p className="mt-3 text-xs font-bold text-charcoal-900">Marked for Checkout</p>
            <p className="mt-0.5 font-sans text-[11px] font-bold tabular-nums text-abaca-700">
              {peso(selectedTotal)}
            </p>
          </div>
        </div>
      </section>

      {/* BASKET SELECTION & FILTER BAR */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-serif text-xl font-bold text-charcoal-900">Your Basket Items</h2>
            <p className="mt-0.5 text-xs text-charcoal-500">
              Check the items you want to purchase now, or adjust quantities before checkout.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                { key: 'all', label: 'All', count: counts.all },
                { key: 'product', label: 'Crafts', count: counts.crafts },
                { key: 'workshop', label: 'Workshops', count: counts.workshops },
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
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Select All Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-abaca-200 bg-white p-4 shadow-xs">
          <label className="flex cursor-pointer select-none items-center gap-3 text-sm font-bold text-charcoal-900">
            <input
              type="checkbox"
              className="h-4 w-4 cursor-pointer rounded border-abaca-300 accent-crimson-600 focus:ring-crimson-600"
              checked={isAllSelected}
              onChange={toggleAll}
            />
            <span>Select All Items ({items.length})</span>
          </label>
          <span className="text-xs font-medium text-abaca-700">
            <strong className="font-sans tabular-nums text-charcoal-900">{selectedIds.size}</strong> of{' '}
            <span className="font-sans tabular-nums">{items.length}</span> item
            {items.length === 1 ? '' : 's'} marked for checkout
          </span>
        </div>

        {/* Cart Items List */}
        {visibleItems.length > 0 ? (
          <div className="space-y-3">
            {visibleItems.map((i) => {
              const isSelected = selectedIds.has(i.id);
              const isWorkshop = i.purchase_type === 'workshop';

              return (
                <article
                  key={i.id}
                  className={`flex flex-col gap-3 rounded-2xl border p-4 shadow-xs transition hover:shadow-md sm:flex-row sm:items-center sm:gap-4 sm:p-5 ${
                    isSelected
                      ? 'border-ochre-400 bg-white ring-2 ring-ochre-300/40'
                      : 'border-abaca-200 bg-canvas/70'
                  }`}
                >
                  {/* Top / Left Info */}
                  <div className="flex w-full min-w-0 flex-1 items-start gap-3">
                    <input
                      type="checkbox"
                      aria-label={`Select ${i.name}`}
                      className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded border-abaca-300 accent-crimson-600 focus:ring-crimson-600 sm:mt-2"
                      checked={isSelected}
                      onChange={() => toggleItem(i.id)}
                    />

                    <Link
                      href={`/customer/browse/${i.product_id}`}
                      className="group relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-abaca-200 bg-ecru transition hover:opacity-90 sm:h-20 sm:w-20"
                      title="View craft listing"
                    >
                      {i.image_path ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={i.image_path}
                          alt={i.name}
                          className="h-full w-full object-cover transition-transform group-hover:scale-105"
                        />
                      ) : isWorkshop ? (
                        <BookOpen size={24} aria-hidden="true" className="text-ochre-700" />
                      ) : (
                        <Package size={24} aria-hidden="true" className="text-ochre-700" />
                      )}
                    </Link>

                    <div className="min-w-0 flex-1 pr-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/customer/browse/${i.product_id}`}
                          className="truncate text-sm font-bold text-charcoal-900 transition hover:text-crimson-700 sm:text-base"
                          title="View product details"
                        >
                          {i.name}
                        </Link>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                            isWorkshop
                              ? 'border-ochre-300 bg-ochre-50 text-ochre-900'
                              : 'border-abaca-200 bg-white text-charcoal-700'
                          }`}
                        >
                          {isWorkshop ? 'Workshop Pass' : 'Handcrafted Craft'}
                        </span>
                      </div>

                      {i.variant && (
                        <p className="mt-1 text-xs font-semibold text-crimson-700">{i.variant}</p>
                      )}

                      {i.session?.date && (
                        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-charcoal-600">
                          <span className="inline-flex items-center gap-1 font-semibold">
                            <CalendarDays size={12} className="text-ochre-700" aria-hidden="true" />
                            <span>{i.session.date}</span>
                          </span>
                          {i.session.time_start && (
                            <span className="inline-flex items-center gap-1">
                              <Clock3 size={12} className="text-ochre-700" aria-hidden="true" />
                              <span>
                                {i.session.time_start}
                                {i.session.time_end ? ` – ${i.session.time_end}` : ''}
                              </span>
                            </span>
                          )}
                        </div>
                      )}

                      {i.attendee_name && (
                        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs font-medium text-charcoal-800">
                          <UserRound size={12} aria-hidden="true" className="text-ochre-700" />
                          <span>Attendee: {i.attendee_name}</span>
                          {i.attendee_for === 'others' && (
                            <span className="rounded-full border border-ochre-300 bg-ochre-100 px-1.5 py-0.5 text-[10px] font-bold text-ochre-900">
                              Guest / Group
                            </span>
                          )}
                        </p>
                      )}

                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                        <Link
                          href={`/customer/browse/${i.product_id}`}
                          className="inline-flex items-center gap-1 font-bold text-ochre-800 hover:text-crimson-700 hover:underline"
                        >
                          <Eye size={13} aria-hidden="true" />
                          <span>View details</span>
                        </Link>
                        <span className="text-abaca-300">·</span>
                        <span className="font-sans tabular-nums text-abaca-700">
                          {peso(i.price)} each
                        </span>
                      </div>
                    </div>

                    {/* Mobile remove */}
                    <button
                      type="button"
                      className="-mt-1 shrink-0 rounded-lg p-1 text-abaca-700 transition hover:bg-crimson-50 hover:text-crimson-700 sm:hidden"
                      aria-label={`Remove ${i.name}`}
                      onClick={() => remove(i.id)}
                    >
                      <X size={16} aria-hidden="true" />
                    </button>
                  </div>

                  {/* Quantity, Subtotal & Desktop Remove */}
                  <div className="flex w-full items-center justify-between gap-4 border-t border-abaca-100 pt-3 sm:w-auto sm:justify-end sm:border-t-0 sm:pt-0">
                    <div className="flex items-center overflow-hidden rounded-xl border border-abaca-300 bg-white shadow-2xs">
                      <button
                        type="button"
                        className="flex h-9 w-9 items-center justify-center text-charcoal-800 transition hover:bg-ochre-50 disabled:opacity-30"
                        disabled={busy || i.quantity <= 1}
                        onClick={() => updateQty(i.id, Math.max(1, i.quantity - 1))}
                        aria-label="Decrease quantity"
                      >
                        <Minus size={13} aria-hidden="true" />
                      </button>
                      <span className="w-9 text-center font-sans text-xs font-bold tabular-nums text-charcoal-900">
                        {i.quantity}
                      </span>
                      <button
                        type="button"
                        className="flex h-9 w-9 items-center justify-center text-charcoal-800 transition hover:bg-ochre-50 disabled:opacity-30"
                        disabled={busy}
                        onClick={() => updateQty(i.id, i.quantity + 1)}
                        aria-label="Increase quantity"
                      >
                        <Plus size={13} aria-hidden="true" />
                      </button>
                    </div>

                    <div className="text-right">
                      <span className="block text-[10px] font-bold uppercase text-abaca-700 sm:hidden">
                        Subtotal
                      </span>
                      <span className="font-sans text-base font-bold tabular-nums text-crimson-700">
                        {peso(i.price * i.quantity)}
                      </span>
                    </div>

                    <button
                      type="button"
                      className="hidden rounded-lg p-2 text-abaca-700 transition hover:bg-crimson-50 hover:text-crimson-700 sm:inline-flex"
                      aria-label={`Remove ${i.name}`}
                      onClick={() => remove(i.id)}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-abaca-300 bg-white px-5 py-10 text-center">
            <p className="font-serif text-base font-bold text-charcoal-900">
              No items in this category
            </p>
            <button
              type="button"
              onClick={() => setFilter('all')}
              className="mt-3 rounded-lg border border-abaca-300 bg-canvas px-4 py-2 text-xs font-bold text-charcoal-800 hover:bg-ochre-50"
            >
              Show All Basket Items
            </button>
          </div>
        )}
      </section>

      {/* Sticky Checkout Summary Bar */}
      <div className="sticky bottom-4 flex flex-col justify-between gap-4 rounded-2xl border border-abaca-200 border-t-4 border-t-crimson-600 bg-white/95 p-4 shadow-xl backdrop-blur-md sm:flex-row sm:items-center sm:p-5">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-abaca-700">
            Selected Subtotal ({selectedItems.length} item{selectedItems.length === 1 ? '' : 's'})
          </p>
          <p className="mt-0.5 font-sans text-2xl font-bold tabular-nums text-crimson-700">
            {peso(selectedTotal)}
          </p>
          {selectedIds.size === 0 && (
            <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-ochre-800">
              <AlertTriangle size={13} aria-hidden="true" />
              <span>Please check at least 1 item above to proceed.</span>
            </p>
          )}
        </div>

        {selectedItems.length > 0 ? (
          <Link
            className="inline-flex w-full items-center justify-center rounded-xl bg-crimson-600 px-6 py-3 text-center text-sm font-bold text-white shadow-sm transition hover:bg-crimson-700 sm:w-auto"
            href={`/checkout?items=${Array.from(selectedIds).join(',')}`}
          >
            Proceed to Checkout ({selectedItems.length})
          </Link>
        ) : (
          <button
            type="button"
            disabled
            className="inline-flex w-full cursor-not-allowed items-center justify-center rounded-xl bg-crimson-600 px-6 py-3 text-center text-sm font-bold text-white opacity-50 sm:w-auto"
          >
            Select Items to Checkout
          </button>
        )}
      </div>
    </div>
  );
}
