'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  MapPin,
  Package,
  PencilLine,
  Phone,
  Search,
  ShoppingBag,
  Trash2,
  UserRound,
  UsersRound,
  X,
  type LucideIcon,
} from 'lucide-react';

interface Row {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  location: string | null;
  profile_picture: string | null;
  order_count: number;
  status: string;
}

type CustomerAction = 'update' | 'toggle' | 'delete';
type FilterStatus = 'all' | 'active' | 'disabled';

type EditableFields = Pick<
  Row,
  'name' | 'email' | 'phone' | 'location'
> & { password?: string };

interface CustomerSectionProps {
  title: string;
  description: string;
  count: number;
  icon: LucideIcon;
  children: React.ReactNode;
}

const statusStyles: Record<'active' | 'disabled', string> = {
  active: 'border-ochre-400 bg-ochre-100 text-ochre-950',
  disabled: 'border-crimson-200 bg-crimson-50 text-crimson-700',
};

function CustomerSection({
  title,
  description,
  count,
  icon: Icon,
  children,
}: CustomerSectionProps) {
  return (
    <section className="overflow-hidden rounded-2xl border border-abaca-200 bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-abaca-100 bg-canvas/60 px-5 py-4 sm:px-6">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-ochre-200 bg-ochre-50 text-ochre-800">
            <Icon size={19} strokeWidth={1.8} aria-hidden="true" />
          </span>

          <div className="min-w-0">
            <h2 className="font-serif text-lg font-bold text-charcoal-900">{title}</h2>
            <p className="mt-0.5 text-xs text-abaca-700 sm:text-sm">{description}</p>
          </div>
        </div>

        <span className="inline-flex min-w-9 items-center justify-center rounded-full border border-abaca-200 bg-white px-3 py-1 font-sans text-xs font-bold tabular-nums text-charcoal-900">
          {count}
        </span>
      </div>

      <div className="divide-y divide-abaca-100">{children}</div>
    </section>
  );
}

export default function CustomersClient({
  initial,
}: {
  initial: Row[];
}) {
  const router = useRouter();

  const [rows, setRows] = useState(initial);
  const [editing, setEditing] = useState<Row | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [warning, setWarning] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterStatus>('all');
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});

  const stats = useMemo(
    () => ({
      all: rows.length,
      active: rows.filter((r) => r.status === 'active').length,
      disabled: rows.filter((r) => r.status === 'disabled').length,
      orders: rows.reduce((sum, r) => sum + Number(r.order_count || 0), 0),
    }),
    [rows]
  );

  const filteredGroups = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    const matches = rows.filter((customer) => {
      const matchesStatus = filter === 'all' || customer.status === filter;

      const matchesSearch =
        !normalizedQuery ||
        [
          customer.id,
          customer.name,
          customer.email,
          customer.phone ?? '',
          customer.location ?? '',
        ].some((value) => String(value).toLowerCase().includes(normalizedQuery));

      return matchesStatus && matchesSearch;
    });

    return {
      active: matches.filter((c) => c.status !== 'disabled'),
      disabled: matches.filter((c) => c.status === 'disabled'),
    };
  }, [rows, query, filter]);

  const filteredCount = filteredGroups.active.length + filteredGroups.disabled.length;

  async function act(
    action: CustomerAction,
    id: number,
    fields?: Partial<EditableFields>,
    customerName?: string
  ) {
    setBusy(true);
    setBusyId(id);
    setFeedback(null);
    setWarning('');

    try {
      const res = await fetch('/api/admin/customers', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action,
          id,
          ...fields,
        }),
      });

      const data = (await res.json()) as {
        status?: string;
        message?: string;
        warning?: string;
      };

      if (!res.ok || data.status !== 'success') {
        setFeedback({
          type: 'error',
          text: data.message ?? 'Could not complete the action. Please try again.',
        });
        return;
      }

      if (action === 'delete') {
        setRows((current) => current.filter((row) => row.id !== id));
        setEditing((current) => (current?.id === id ? null : current));
        setConfirmDeleteId(null);
        setWarning(data.warning ?? '');
        setFeedback({
          type: 'success',
          text: `${customerName || `Customer #${id}`} deleted. Order history remains anonymized.`,
        });
      }

      if (action === 'toggle') {
        const targetRow = rows.find((row) => row.id === id);
        const nextStatus = targetRow?.status === 'active' ? 'disabled' : 'active';
        setRows((current) =>
          current.map((row) =>
            row.id === id
              ? {
                  ...row,
                  status: row.status === 'active' ? 'disabled' : 'active',
                }
              : row
          )
        );
        setFeedback({
          type: 'success',
          text: `${customerName || `Customer #${id}`} updated to "${nextStatus === 'active' ? 'Active' : 'Disabled'}".`,
        });
      }

      if (action === 'update' && fields) {
        const { password: _password, ...profileFields } = fields;
        setRows((current) =>
          current.map((row) => (row.id === id ? { ...row, ...profileFields } : row))
        );

        setEditing(null);
        setNewPassword('');
        setShowPassword(false);
        setFeedback({
          type: 'success',
          text: _password
            ? 'Customer information and password updated successfully.'
            : 'Customer information updated successfully.',
        });
      }

      router.refresh();
    } catch {
      setFeedback({
        type: 'error',
        text: 'Unable to complete the action. Check your connection and try again.',
      });
    } finally {
      setBusy(false);
      setBusyId(null);
    }
  }

  function startEditing(customer: Row) {
    setFeedback(null);
    setWarning('');
    setConfirmDeleteId(null);
    setNewPassword('');
    setShowPassword(false);
    setEditing({ ...customer });
  }

  const outlineBtnClass =
    'inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-abaca-300 bg-white px-3.5 py-2 text-xs font-bold text-charcoal-800 transition hover:border-ochre-500 hover:bg-ochre-50 disabled:cursor-not-allowed disabled:opacity-50';

  const actionClass =
    'inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-50';

  function renderCustomerRow(customer: Row) {
    const isEditing = editing?.id === customer.id;
    const isDisabled = customer.status === 'disabled';
    const isBusy = busy && busyId === customer.id;
    const isConfirmingDelete = confirmDeleteId === customer.id;
    const showPhoto = Boolean(customer.profile_picture) && !failedImages[customer.id];

    return (
      <article
        key={customer.id}
        aria-busy={isBusy}
        className="px-5 py-4 transition-colors hover:bg-canvas/70 sm:px-6"
      >
        {isEditing && editing ? (
          <form
            className="space-y-4 rounded-2xl border border-abaca-200 bg-canvas/60 p-4 sm:p-5"
            onSubmit={(event) => {
              event.preventDefault();

              if (newPassword.length > 0 && newPassword.length < 8) {
                setFeedback({
                  type: 'error',
                  text: 'Password must be at least 8 characters.',
                });
                return;
              }

              void act(
                'update',
                customer.id,
                {
                  name: editing.name.trim(),
                  email: editing.email.trim(),
                  phone: editing.phone ?? '',
                  location: editing.location ?? '',
                  ...(newPassword.length > 0 ? { password: newPassword } : {}),
                },
                editing.name.trim()
              );
            }}
          >
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-ochre-200 bg-ochre-50 text-ochre-800">
                <PencilLine size={18} aria-hidden="true" />
              </span>
              <div>
                <h3 className="font-serif text-base font-bold text-charcoal-900">
                  Edit customer details
                </h3>
                <p className="mt-0.5 text-xs text-abaca-700">
                  Update contact info or set a new password. Order history will remain unchanged.
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-charcoal-800">
                  Name
                </span>
                <input
                  className="input w-full rounded-xl"
                  maxLength={100}
                  autoComplete="name"
                  required
                  value={editing.name}
                  onChange={(event) =>
                    setEditing({
                      ...editing,
                      name: event.target.value,
                    })
                  }
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-charcoal-800">
                  Email
                </span>
                <input
                  className="input w-full rounded-xl"
                  type="email"
                  maxLength={100}
                  autoComplete="email"
                  required
                  value={editing.email}
                  onChange={(event) =>
                    setEditing({
                      ...editing,
                      email: event.target.value,
                    })
                  }
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-charcoal-800">
                  Phone
                </span>
                <input
                  className="input w-full rounded-xl"
                  type="tel"
                  maxLength={30}
                  autoComplete="tel"
                  value={editing.phone ?? ''}
                  onChange={(event) =>
                    setEditing({
                      ...editing,
                      phone: event.target.value,
                    })
                  }
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-charcoal-800">
                  Location
                </span>
                <input
                  className="input w-full rounded-xl"
                  maxLength={100}
                  autoComplete="address-level2"
                  value={editing.location ?? ''}
                  onChange={(event) =>
                    setEditing({
                      ...editing,
                      location: event.target.value,
                    })
                  }
                />
              </label>

              <div className="sm:col-span-2">
                <label
                  htmlFor={`customer-password-${customer.id}`}
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-charcoal-800"
                >
                  <KeyRound size={14} className="text-ochre-800" aria-hidden="true" />
                  <span>
                    New password <span className="font-normal text-charcoal-500">(optional)</span>
                  </span>
                </label>

                <div className="relative">
                  <input
                    id={`customer-password-${customer.id}`}
                    className="input w-full rounded-xl pr-11"
                    type={showPassword ? 'text' : 'password'}
                    minLength={8}
                    maxLength={128}
                    autoComplete="new-password"
                    placeholder="Leave blank to keep current password"
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-charcoal-500 transition hover:bg-canvas hover:text-charcoal-900"
                  >
                    {showPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                  </button>
                </div>

                <p className="mt-1 text-[11px] text-charcoal-500">
                  Minimum 8 characters. Leave empty to keep their current password.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 border-t border-abaca-200 pt-3">
              <button
                type="submit"
                className={`${actionClass} bg-crimson-700 text-white hover:bg-crimson-800`}
                disabled={busy}
              >
                {isBusy ? 'Saving…' : 'Save changes'}
              </button>

              <button
                type="button"
                className={outlineBtnClass}
                disabled={busy}
                onClick={() => {
                  setEditing(null);
                  setNewPassword('');
                  setShowPassword(false);
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3.5">
              {showPhoto ? (
                <img
                  src={customer.profile_picture ?? ''}
                  alt={`${customer.name}'s profile`}
                  onError={() =>
                    setFailedImages((prev) => ({ ...prev, [customer.id]: true }))
                  }
                  className="h-11 w-11 shrink-0 rounded-full border-2 border-ochre-300 bg-ecru object-cover"
                />
              ) : (
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-ochre-300 bg-ecru font-serif text-base font-bold text-crimson-700">
                  {customer.name.trim().charAt(0).toUpperCase() || (
                    <UserRound size={18} aria-hidden="true" />
                  )}
                </span>
              )}

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="break-words text-sm font-bold text-charcoal-900 sm:text-base">
                    {customer.name}
                  </h3>

                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                      isDisabled ? statusStyles.disabled : statusStyles.active
                    }`}
                  >
                    {isDisabled ? (
                      <Ban size={11} aria-hidden="true" />
                    ) : (
                      <CheckCircle2 size={11} aria-hidden="true" />
                    )}
                    <span>{isDisabled ? 'Disabled' : 'Active'}</span>
                  </span>

                  <span className="rounded-full border border-abaca-200 bg-canvas px-2 py-0.5 text-[10px] font-semibold tabular-nums text-charcoal-600">
                    ID #{customer.id}
                  </span>
                </div>

                <p className="mt-0.5 inline-flex max-w-full items-center gap-1.5 break-all text-xs text-charcoal-500">
                  <Mail size={12} className="shrink-0 text-ochre-700" aria-hidden="true" />
                  <span>{customer.email}</span>
                </p>

                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-abaca-700">
                  <span className="inline-flex items-center gap-1">
                    <Phone size={12} className="text-ochre-700" aria-hidden="true" />
                    <span>{customer.phone || 'No phone number'}</span>
                  </span>

                  <span className="inline-flex items-center gap-1">
                    <MapPin size={12} className="text-ochre-700" aria-hidden="true" />
                    <span>{customer.location || 'Location not specified'}</span>
                  </span>

                  <span className="inline-flex items-center gap-1 font-sans tabular-nums">
                    <Package size={12} className="text-ochre-700" aria-hidden="true" />
                    <span>
                      {customer.order_count} {customer.order_count === 1 ? 'order' : 'orders'}
                    </span>
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:justify-end">
              <button
                type="button"
                className={outlineBtnClass}
                disabled={busy}
                onClick={() => startEditing(customer)}
              >
                <PencilLine size={14} aria-hidden="true" />
                Edit
              </button>

              <button
                type="button"
                className={`${actionClass} border border-abaca-300 bg-white text-charcoal-800 hover:border-ochre-400 hover:bg-ochre-50`}
                disabled={busy}
                onClick={() => void act('toggle', customer.id, undefined, customer.name)}
              >
                {isDisabled ? (
                  <>
                    <CheckCircle2 size={14} aria-hidden="true" />
                    Enable
                  </>
                ) : (
                  <>
                    <Ban size={14} aria-hidden="true" />
                    Disable
                  </>
                )}
              </button>

              {isConfirmingDelete ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void act('delete', customer.id, undefined, customer.name)}
                    className={`${actionClass} bg-crimson-700 text-white hover:bg-crimson-800`}
                  >
                    {isBusy ? 'Deleting…' : 'Confirm Delete'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmDeleteId(null)}
                    className={outlineBtnClass}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className={`${actionClass} border border-crimson-200 bg-white text-crimson-700 hover:bg-crimson-50`}
                  disabled={busy}
                  onClick={() => setConfirmDeleteId(customer.id)}
                >
                  <Trash2 size={14} aria-hidden="true" />
                  Delete
                </button>
              )}
            </div>
          </div>
        )}
      </article>
    );
  }

  return (
    <div className="mt-6 min-w-0 space-y-6 pb-8 font-sans">
      {/* 1. CLICKABLE ACCOUNT OVERVIEW */}
      <section aria-label="Customer account summary" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-serif text-lg font-bold text-charcoal-900">
              Account Overview
            </h2>
            <p className="text-xs text-abaca-700">
              Tap a card below to filter customers by account status.
            </p>
          </div>
          {filter !== 'all' && (
            <button
              type="button"
              onClick={() => setFilter('all')}
              className="text-xs font-bold text-crimson-700 hover:underline"
            >
              Show all customers
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {[
            {
              key: 'all' as const,
              label: 'Total Customers',
              value: stats.all,
              description: 'Registered patron accounts',
              Icon: UsersRound,
            },
            {
              key: 'active' as const,
              label: 'Active Accounts',
              value: stats.active,
              description: 'Enabled for shopping',
              Icon: CheckCircle2,
            },
            {
              key: 'disabled' as const,
              label: 'Disabled Accounts',
              value: stats.disabled,
              description: 'Access paused by admin',
              Icon: Ban,
            },
          ].map((item) => {
            const active = filter === item.key && (item.key !== 'all' || filter === 'all');
            const isHighlighted = item.key === 'all' ? filter === 'all' : filter === item.key;
            const Icon = item.Icon;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() =>
                  setFilter(item.key === 'all' ? 'all' : active ? 'all' : item.key)
                }
                aria-pressed={isHighlighted}
                className={`group rounded-2xl border p-4 text-left shadow-xs transition hover:-translate-y-0.5 hover:shadow-md ${
                  isHighlighted
                    ? 'border-crimson-600 bg-ochre-50/70 ring-2 ring-crimson-500/15'
                    : 'border-abaca-200 bg-white hover:border-ochre-400'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
                      isHighlighted
                        ? 'bg-crimson-600 text-white'
                        : 'bg-ochre-50 text-ochre-800 group-hover:bg-ochre-100'
                    }`}
                  >
                    <Icon size={17} aria-hidden="true" />
                  </span>
                  <span className="font-sans text-2xl font-bold tabular-nums text-charcoal-900">
                    {item.value.toLocaleString()}
                  </span>
                </div>

                <p className="mt-3 text-xs font-bold text-charcoal-900">{item.label}</p>
                <p className="mt-0.5 text-[11px] text-abaca-700">{item.description}</p>
              </button>
            );
          })}

          <div className="rounded-2xl border border-abaca-200 bg-white p-4 text-left shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-ochre-50 text-ochre-800">
                <ShoppingBag size={17} aria-hidden="true" />
              </span>
              <span className="font-sans text-2xl font-bold tabular-nums text-charcoal-900">
                {stats.orders.toLocaleString()}
              </span>
            </div>

            <p className="mt-3 text-xs font-bold text-charcoal-900">Orders Placed</p>
            <p className="mt-0.5 text-[11px] text-abaca-700">Across all customer accounts</p>
          </div>
        </div>
      </section>

      {/* 2. SEARCH & FILTER PILLS */}
      <section className="space-y-3 rounded-2xl border border-abaca-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-serif text-lg font-bold text-charcoal-900">Find Customers</h2>
            <p className="text-xs text-abaca-700">
              Showing{' '}
              <strong className="font-sans tabular-nums text-charcoal-900">{filteredCount}</strong>{' '}
              of <span className="font-sans tabular-nums">{rows.length}</span> customer
              {rows.length === 1 ? '' : 's'}
            </p>
          </div>

          <div className="relative w-full sm:max-w-sm">
            <Search
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-abaca-700"
              aria-hidden="true"
            />
            <input
              id="customer-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search name, email, phone, location, or ID..."
              aria-label="Search customers"
              className="w-full rounded-xl border border-abaca-200 bg-canvas py-2.5 pl-10 pr-9 text-xs text-charcoal-900 outline-none transition placeholder:text-abaca-500 focus:border-ochre-600 focus:bg-white"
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
              { key: 'disabled', label: 'Disabled' },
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
                  {stats[tab.key]}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* FEEDBACK BANNERS */}
      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs font-semibold sm:text-sm ${
            feedback.type === 'success'
              ? 'border-ochre-300 bg-ochre-50 text-ochre-900'
              : 'border-crimson-200 bg-crimson-50 text-crimson-800'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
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

      {warning && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900 sm:text-sm"
        >
          <AlertCircle size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
          <p className="flex-1">{warning}</p>
          <button
            type="button"
            onClick={() => setWarning('')}
            aria-label="Dismiss notice"
            className="rounded p-0.5 hover:bg-amber-100"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* 3. CUSTOMER SECTIONS */}
      {rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-abaca-300 bg-white px-6 py-12 text-center">
          <UsersRound size={28} className="mx-auto text-ochre-700" aria-hidden="true" />
          <h2 className="mt-3 font-serif text-xl font-bold text-charcoal-900">
            No customer accounts yet
          </h2>
          <p className="mt-1 text-xs text-charcoal-500 sm:text-sm">
            Customer accounts will appear here when patrons register.
          </p>
        </div>
      ) : filteredCount === 0 ? (
        <div className="rounded-2xl border border-dashed border-abaca-300 bg-white px-6 py-12 text-center">
          <Search size={26} className="mx-auto text-ochre-700" aria-hidden="true" />
          <h2 className="mt-3 font-serif text-xl font-bold text-charcoal-900">
            No customer accounts match your filters
          </h2>
          <p className="mt-1 text-xs text-charcoal-500 sm:text-sm">
            Try another search term or choose a different account status.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setFilter('all');
            }}
            className={`${outlineBtnClass} mt-4`}
          >
            Clear Filters
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {filteredGroups.active.length > 0 && (
            <CustomerSection
              title="Active Customers"
              description="Customer accounts currently able to browse, order crafts, and book workshops."
              count={filteredGroups.active.length}
              icon={CheckCircle2}
            >
              {filteredGroups.active.map((customer) => renderCustomerRow(customer))}
            </CustomerSection>
          )}

          {filteredGroups.disabled.length > 0 && (
            <CustomerSection
              title="Disabled Customers"
              description="Customer accounts paused by an administrator."
              count={filteredGroups.disabled.length}
              icon={Ban}
            >
              {filteredGroups.disabled.map((customer) => renderCustomerRow(customer))}
            </CustomerSection>
          )}
        </div>
      )}
    </div>
  );
}
