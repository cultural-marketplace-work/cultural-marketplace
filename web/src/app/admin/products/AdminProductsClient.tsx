'use client';

import { Fragment, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  Lock,
  Package,
  PencilLine,
  Search,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';

type Row = {
  id: number;
  name: string;
  price: number;
  status: string;
  artisan: string;
  category: string | null;
  order_count: number;
  stock_quantity: number;
};

type Summary = {
  total: number;
  active: number;
  recent: Array<{
    order_id: number;
    customer_name: string | null;
    quantity: number;
    status: string;
    purchase_type: string;
    created_at: string;
  }>;
};

const peso = (amount: number) =>
  `₱${Number(amount || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export default function AdminProductsClient({ initial }: { initial: Row[] }) {
  const router = useRouter();

  const [rows, setRows] = useState<Row[]>(initial);
  const [editId, setEditId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [form, setForm] = useState({
    name: '',
    price: '',
    category: '',
    status: 'active',
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const [summaries, setSummaries] = useState<
    Record<number, Summary | 'loading' | 'error'>
  >({});
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive' | 'ordered'>(
    'all'
  );
  const [artisanFilter, setArtisanFilter] = useState<'regular' | 'deleted'>('regular');

  function startEdit(p: Row) {
    setOpenId(null);
    setConfirmDeleteId(null);
    setEditId(p.id);
    setForm({
      name: p.name,
      price: String(p.price),
      category: p.category ?? '',
      status: p.status === 'inactive' ? 'inactive' : 'active',
    });
    setMsg(null);
  }

  async function save(id: number) {
    const row = rows.find((r) => r.id === id);
    const locked = (row?.order_count ?? 0) > 0;

    setBusy(true);
    setMsg(null);

    try {
      const res = await fetch(`/api/admin/products/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          locked
            ? { status: form.status }
            : {
                name: form.name,
                price: Number(form.price),
                category: form.category,
                status: form.status,
              }
        ),
      });

      const data = await res.json();

      if (data.status === 'success') {
        setRows((l) =>
          l.map((r) =>
            r.id !== id
              ? r
              : locked
                ? { ...r, status: form.status }
                : {
                    ...r,
                    name: form.name.trim(),
                    price: Number(form.price),
                    category: form.category.trim() || null,
                    status: form.status,
                  }
          )
        );

        setEditId(null);
        setMsg({ text: 'Product updated successfully.' });
        router.refresh();
      } else {
        setMsg({ text: data.message ?? 'Update failed.', error: true });
      }
    } catch {
      setMsg({ text: 'Update failed. Please try again.', error: true });
    } finally {
      setBusy(false);
    }
  }

  async function remove(p: Row) {
    setBusy(true);
    setMsg(null);

    try {
      const res = await fetch(`/api/admin/products/${p.id}`, {
        method: 'DELETE',
      });

      const data = await res.json();

      if (data.status === 'success') {
        setRows((l) => l.filter((x) => x.id !== p.id));
        setConfirmDeleteId(null);
        setMsg({ text: `"${p.name}" was deleted.` });
        router.refresh();
      } else {
        setMsg({ text: data.message ?? 'Delete failed.', error: true });
      }
    } catch {
      setMsg({ text: 'Delete failed. Please try again.', error: true });
    } finally {
      setBusy(false);
    }
  }

  async function toggleDetails(id: number) {
    if (openId === id) {
      setOpenId(null);
      return;
    }

    setEditId(null);
    setConfirmDeleteId(null);
    setOpenId(id);
    setSummaries((s) => ({ ...s, [id]: 'loading' }));

    try {
      const res = await fetch(`/api/admin/products/${id}/orders`);
      const data = await res.json();

      setSummaries((s) => ({
        ...s,
        [id]: data.status === 'success' ? data.summary : 'error',
      }));
    } catch {
      setSummaries((s) => ({ ...s, [id]: 'error' }));
    }
  }

  const q = query.trim().toLowerCase();

  const deletedArtisanCount = useMemo(
    () => rows.filter((r) => r.artisan === 'Deleted artisan').length,
    [rows]
  );

  const visible = useMemo(
    () =>
      rows.filter((r) => {
        const matchesArtisanGroup =
          artisanFilter === 'deleted'
            ? r.artisan === 'Deleted artisan'
            : r.artisan !== 'Deleted artisan';

        const matchesStatus =
          statusFilter === 'all'
            ? true
            : statusFilter === 'ordered'
              ? r.order_count > 0
              : statusFilter === 'active'
                ? r.status === 'active'
                : r.status !== 'active';

        const matchesSearch =
          !q ||
          r.name.toLowerCase().includes(q) ||
          r.artisan.toLowerCase().includes(q) ||
          (r.category ?? '').toLowerCase().includes(q);

        return matchesArtisanGroup && matchesStatus && matchesSearch;
      }),
    [rows, artisanFilter, statusFilter, q]
  );

  const counts = useMemo(
    () => ({
      all: rows.length,
      active: rows.filter((r) => r.status === 'active').length,
      inactive: rows.filter((r) => r.status !== 'active').length,
      ordered: rows.filter((r) => r.order_count > 0).length,
    }),
    [rows]
  );

  const btn =
    'inline-flex min-h-8 items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-50';

  const labelCls =
    'mb-1.5 block text-xs font-bold text-charcoal-800';

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-8 font-sans">
      {/* PAGE HEADER */}
      <header className="relative isolate overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-[#4b1717] via-[#7f2422] to-[#9E2A2B] px-6 py-7 text-white shadow-lg sm:px-9 sm:py-9">
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 opacity-[0.12]"
          style={{
            backgroundImage: "url('/images/kalinga-weave.svg')",
            backgroundSize: '240px',
          }}
        />
        <div
          aria-hidden="true"
          className="absolute -right-20 -top-32 -z-10 h-80 w-80 rounded-full border border-white/10"
        />

        <div className="relative flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-2xl">
            <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-ochre-200">
              <Package size={15} aria-hidden="true" />
              Marketplace inventory
            </p>

            <h1 className="mt-3 font-serif text-3xl font-bold leading-tight sm:text-4xl">
              Product Management
            </h1>

            <p className="mt-3 text-sm leading-6 text-white/80 sm:text-base">
              Manage Indigenous crafts and cultural products, monitor inventory,
              and review customer orders and product listings.
            </p>
          </div>

          <div className="rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-sm font-semibold tabular-nums text-ochre-100">
            {rows.length} {rows.length === 1 ? 'product listing' : 'product listings'}
          </div>
        </div>
      </header>

      {/* SUMMARY CARDS */}
      <section aria-label="Product summary" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[
          {
            key: 'all' as const,
            label: 'Total Products',
            value: counts.all,
            description: 'All craft listings',
            Icon: Package,
          },
          {
            key: 'active' as const,
            label: 'Active Listings',
            value: counts.active,
            description: 'Visible to shoppers',
            Icon: CheckCircle2,
          },
          {
            key: 'inactive' as const,
            label: 'Inactive Listings',
            value: counts.inactive,
            description: 'Hidden from storefront',
            Icon: AlertCircle,
          },
          {
            key: 'ordered' as const,
            label: 'With Orders',
            value: counts.ordered,
            description: 'Products purchased',
            Icon: ShoppingBag,
          },
        ].map(({ key, label, value, description, Icon }) => {
          const active = statusFilter === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key === 'all' ? 'all' : active ? 'all' : key)}
              aria-pressed={active}
              className={`group rounded-2xl border p-4 text-left shadow-xs transition hover:-translate-y-0.5 hover:shadow-md ${
                active
                  ? 'border-crimson-600 bg-ochre-50/70 ring-2 ring-crimson-500/15'
                  : 'border-abaca-200 bg-white hover:border-ochre-400'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
                    active
                      ? 'bg-crimson-600 text-white'
                      : 'bg-ochre-50 text-ochre-800 group-hover:bg-ochre-100'
                  }`}
                >
                  <Icon size={17} aria-hidden="true" />
                </span>
                <span className="font-sans text-2xl font-bold tabular-nums text-charcoal-900">
                  {value}
                </span>
              </div>
              <p className="mt-3 text-xs font-bold text-charcoal-900">{label}</p>
              <p className="mt-0.5 text-[11px] text-abaca-700">{description}</p>
            </button>
          );
        })}
      </section>

      {/* SEARCH & FILTERS */}
      <section className="space-y-3 rounded-2xl border border-abaca-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-serif text-lg font-bold text-charcoal-900">Find Products</h2>
            <p className="text-xs text-abaca-700">
              Showing <strong className="font-sans tabular-nums text-charcoal-900">{visible.length}</strong> of{' '}
              <span className="font-sans tabular-nums">{rows.length}</span> product{rows.length === 1 ? '' : 's'}
            </p>
          </div>

          <div className="relative w-full sm:max-w-sm">
            <Search
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-abaca-700"
              aria-hidden="true"
            />
            <input
              type="search"
              className="w-full rounded-xl border border-abaca-200 bg-canvas py-2.5 pl-10 pr-9 text-xs text-charcoal-900 outline-none transition placeholder:text-abaca-500 focus:border-ochre-600 focus:bg-white"
              placeholder="Search product, artisan, or category…"
              aria-label="Search products"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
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

        <div className="flex flex-wrap items-center gap-2 border-t border-abaca-100 pt-3">
          {(
            [
              { key: 'all', label: 'All' },
              { key: 'active', label: 'Active' },
              { key: 'inactive', label: 'Inactive' },
              { key: 'ordered', label: 'With Orders' },
            ] as const
          ).map((f) => {
            const active = statusFilter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => setStatusFilter(f.key)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                  active
                    ? 'border-crimson-600 bg-crimson-600 text-white shadow-xs'
                    : 'border-abaca-200 bg-white text-charcoal-700 hover:border-ochre-400 hover:bg-ochre-50'
                }`}
              >
                <span>{f.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 font-sans text-[10px] tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-canvas text-abaca-700'
                  }`}
                >
                  {counts[f.key]}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              setArtisanFilter((f) => (f === 'regular' ? 'deleted' : 'regular'));
              setStatusFilter('all');
            }}
            className={`ml-auto inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
              artisanFilter === 'deleted'
                ? 'border-crimson-600 bg-crimson-600 text-white shadow-xs'
                : 'border-abaca-200 bg-white text-charcoal-700 hover:border-ochre-400 hover:bg-ochre-50'
            }`}
          >
            Deleted Artisan ({deletedArtisanCount})
          </button>
        </div>
      </section>

      {/* FEEDBACK MESSAGE */}
      {msg && (
        <div
          role={msg.error ? 'alert' : 'status'}
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs font-semibold sm:text-sm ${
            msg.error
              ? 'border-crimson-200 bg-crimson-50 text-crimson-800'
              : 'border-ochre-300 bg-ochre-50 text-ochre-900'
          }`}
        >
          {msg.error ? (
            <AlertCircle size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
          )}
          <p className="flex-1">{msg.text}</p>
          <button
            type="button"
            onClick={() => setMsg(null)}
            aria-label="Dismiss message"
            className="rounded p-0.5 hover:bg-black/5"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* PRODUCT TABLE */}
      <div className="overflow-x-auto rounded-2xl border border-abaca-200 bg-white shadow-xs">
        <table className="w-full min-w-[920px] text-left text-sm">
          <thead className="border-b border-abaca-200 bg-canvas text-xs font-bold uppercase tracking-wider text-charcoal-700">
            <tr>
              <th className="px-4 py-3.5">Product</th>
              <th className="px-4 py-3.5">Artisan</th>
              <th className="px-4 py-3.5">Category</th>
              <th className="px-4 py-3.5">Price</th>
              <th className="px-4 py-3.5">Stock</th>
              <th className="px-4 py-3.5">Orders</th>
              <th className="px-4 py-3.5">Status</th>
              <th className="px-4 py-3.5 text-right">Actions</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-abaca-100">
            {visible.map((p) => {
              const isConfirmingDelete = confirmDeleteId === p.id;
              return (
                <Fragment key={p.id}>
                  <tr className="transition-colors hover:bg-canvas/70">
                    <td className="px-4 py-3.5 font-bold text-charcoal-900">
                      {p.name}
                    </td>

                    <td className="px-4 py-3.5 font-medium text-charcoal-700">
                      {p.artisan}
                    </td>

                    <td className="px-4 py-3.5 text-charcoal-600">
                      {p.category || '—'}
                    </td>

                    <td className="px-4 py-3.5 font-bold tabular-nums text-charcoal-900">
                      {peso(p.price)}
                    </td>

                    <td className="px-4 py-3.5 font-semibold tabular-nums text-charcoal-800">
                      {p.artisan === 'Deleted artisan' ? '—' : p.stock_quantity}
                    </td>

                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${
                          p.order_count > 0
                            ? 'bg-ochre-100 text-ochre-950'
                            : 'bg-canvas text-charcoal-500 border border-abaca-200'
                        }`}
                      >
                        {p.order_count}
                      </span>
                    </td>

                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-bold capitalize ${
                          p.status === 'active'
                            ? 'border-ochre-400 bg-ochre-100 text-ochre-950'
                            : 'border-abaca-300 bg-ecru text-charcoal-700'
                        }`}
                      >
                        {p.status.replace(/_/g, ' ')}
                      </span>
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          className={`${btn} border-ochre-300 bg-white text-ochre-900 hover:bg-ochre-50`}
                          disabled={busy}
                          onClick={() => startEdit(p)}
                        >
                          <PencilLine size={13} aria-hidden="true" />
                          {p.order_count > 0 ? 'Edit status' : 'Edit'}
                        </button>

                        <button
                          type="button"
                          className={`${btn} border-abaca-300 bg-white text-charcoal-800 hover:bg-canvas`}
                          onClick={() => void toggleDetails(p.id)}
                        >
                          <ClipboardList size={13} aria-hidden="true" />
                          {openId === p.id ? 'Hide orders' : 'Orders'}
                        </button>

                        {isConfirmingDelete ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              className={`${btn} border-crimson-700 bg-crimson-700 text-white hover:bg-crimson-800`}
                              disabled={busy}
                              onClick={() => void remove(p)}
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              className={`${btn} border-abaca-300 bg-white text-charcoal-700 hover:bg-canvas`}
                              disabled={busy}
                              onClick={() => setConfirmDeleteId(null)}
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className={`${btn} border-crimson-200 bg-crimson-50 text-crimson-700 hover:bg-crimson-100`}
                            disabled={busy}
                            onClick={() => setConfirmDeleteId(p.id)}
                          >
                            <Trash2 size={13} aria-hidden="true" />
                            Delete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>

                  {/* EDIT PANEL */}
                  {editId === p.id && (
                    <tr className="bg-canvas/80">
                      <td colSpan={8} className="px-4 py-4">
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                          <div>
                            <label htmlFor={`edit-name-${p.id}`} className={labelCls}>
                              Product name
                            </label>
                            <input
                              id={`edit-name-${p.id}`}
                              className="input text-sm"
                              value={form.name}
                              disabled={p.order_count > 0}
                              onChange={(e) => setForm({ ...form, name: e.target.value })}
                            />
                          </div>

                          <div>
                            <label htmlFor={`edit-cat-${p.id}`} className={labelCls}>
                              Category
                            </label>
                            <input
                              id={`edit-cat-${p.id}`}
                              className="input text-sm"
                              value={form.category}
                              disabled={p.order_count > 0}
                              onChange={(e) => setForm({ ...form, category: e.target.value })}
                            />
                          </div>

                          <div>
                            <label htmlFor={`edit-price-${p.id}`} className={labelCls}>
                              Price (₱)
                            </label>
                            <input
                              id={`edit-price-${p.id}`}
                              className="input text-sm"
                              type="number"
                              min="0"
                              step="0.01"
                              value={form.price}
                              disabled={p.order_count > 0}
                              onChange={(e) => setForm({ ...form, price: e.target.value })}
                            />
                          </div>

                          <div>
                            <label htmlFor={`edit-status-${p.id}`} className={labelCls}>
                              Status
                            </label>
                            <select
                              id={`edit-status-${p.id}`}
                              className="input text-sm"
                              value={form.status}
                              onChange={(e) => setForm({ ...form, status: e.target.value })}
                            >
                              <option value="active">Active</option>
                              <option value="inactive">Inactive</option>
                            </select>
                          </div>
                        </div>

                        {p.order_count > 0 && (
                          <p className="mt-3 inline-flex items-center gap-2 rounded-xl border border-abaca-200 bg-white px-3 py-2 text-xs font-medium text-charcoal-700">
                            <Lock size={14} className="shrink-0 text-ochre-800" aria-hidden="true" />
                            <span>
                              This product has {p.order_count} order{p.order_count === 1 ? '' : 's'}. Only the listing status can be changed.
                            </span>
                          </p>
                        )}

                        <div className="mt-3 flex gap-2">
                          <button
                            type="button"
                            className="btn-primary px-4 py-2 text-xs"
                            disabled={busy}
                            onClick={() => void save(p.id)}
                          >
                            {busy ? 'Saving…' : 'Save changes'}
                          </button>

                          <button
                            type="button"
                            className="btn-outline px-4 py-2 text-xs"
                            disabled={busy}
                            onClick={() => setEditId(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}

                  {/* ORDER HISTORY PANEL */}
                  {openId === p.id &&
                    (() => {
                      const s = summaries[p.id];

                      return (
                        <tr className="bg-canvas/80">
                          <td colSpan={8} className="px-4 py-4 text-sm">
                            {s === 'loading' || s === undefined ? (
                              <p className="text-xs font-medium text-charcoal-600">
                                Loading order history…
                              </p>
                            ) : s === 'error' ? (
                              <p className="text-xs font-semibold text-crimson-700">
                                Could not load order history.
                              </p>
                            ) : s.total === 0 ? (
                              <p className="text-xs font-semibold text-ochre-900">
                                No orders yet. This product can be edited or deleted freely.
                              </p>
                            ) : (
                              <div className="space-y-2">
                                <p className="text-sm font-bold text-charcoal-900">
                                  {s.total} order{s.total === 1 ? '' : 's'} · {s.active} active
                                  <span className="ml-2 text-xs font-medium text-crimson-700">
                                    Cannot be deleted; set status to Inactive instead.
                                  </span>
                                </p>

                                <ul className="space-y-1.5 text-xs text-charcoal-700">
                                  {s.recent.map((r, i) => (
                                    <li key={`${r.order_id}-${i}`} className="rounded-lg border border-abaca-200 bg-white px-3 py-2">
                                      <strong className="text-charcoal-900">Order #{r.order_id}</strong> ·{' '}
                                      {r.customer_name ?? 'Customer'} · Qty ×{r.quantity} ·{' '}
                                      <span className="capitalize">{r.purchase_type}</span> ·{' '}
                                      <span className="font-semibold capitalize text-ochre-900">
                                        {r.status.replace(/_/g, ' ')}
                                      </span>{' '}
                                      ·{' '}
                                      {new Date(r.created_at).toLocaleDateString('en-PH', {
                                        day: 'numeric',
                                        month: 'short',
                                        year: 'numeric',
                                      })}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })()}
                </Fragment>
              );
            })}

            {/* EMPTY STATE */}
            {visible.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-12 text-center text-sm text-charcoal-600">
                  {artisanFilter === 'deleted'
                    ? 'No deleted artisan products found.'
                    : 'No products match your current filters.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
