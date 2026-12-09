'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Briefcase,
  Check,
  CheckCircle2,
  Home,
  MapPin,
  Phone,
  Plus,
  Star,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';

interface Row {
  id: number;
  label: string;
  full_name: string | null;
  phone: string | null;
  address: string;
  landmark: string | null;
  is_default: boolean;
}

const LABEL_PRESETS = ['Home', 'Office', 'Family', 'Shop'];
const PHONE_RE = /^(09\d{9}|\+639\d{9})$/;

function getLabelIcon(label: string) {
  const lower = label.toLowerCase();
  if (lower.includes('home')) return <Home size={16} aria-hidden="true" />;
  if (lower.includes('office') || lower.includes('work') || lower.includes('shop')) {
    return <Briefcase size={16} aria-hidden="true" />;
  }
  return <MapPin size={16} aria-hidden="true" />;
}

export default function AddressesClient({ initial }: { initial: Row[] }) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>(initial);
  const [adding, setAdding] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [form, setForm] = useState({
    label: 'Home',
    full_name: '',
    phone: '',
    address: '',
    landmark: '',
    is_default: initial.length === 0,
  });
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  useEffect(() => {
    setRows(initial);
  }, [initial]);

  async function callApi(body: Record<string, unknown>) {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/customer/account/addresses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as { status?: string; message?: string };
      if (!res.ok || data.status !== 'success') {
        throw new Error(data.message || 'Could not update your address book.');
      }
      return true;
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Network error. Please try again.',
      });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleAdd() {
    if (!form.address.trim()) {
      setFeedback({ type: 'error', text: 'Please enter the complete delivery address.' });
      return;
    }
    if (form.phone.trim() && !PHONE_RE.test(form.phone.trim())) {
      setFeedback({
        type: 'error',
        text: 'Please enter a valid Philippine mobile number (09xxxxxxxxx) or leave it blank.',
      });
      return;
    }

    const willBeDefault = form.is_default || rows.length === 0;
    const ok = await callApi({
      action: 'create',
      ...form,
      is_default: willBeDefault,
    });
    if (!ok) return;

    setAdding(false);
    setForm({
      label: 'Home',
      full_name: '',
      phone: '',
      address: '',
      landmark: '',
      is_default: false,
    });
    setFeedback({ type: 'success', text: 'New delivery address saved.' });
    router.refresh();
  }

  async function handleSetDefault(id: number) {
    const ok = await callApi({ action: 'set-default', id });
    if (!ok) return;

    setRows((rs) => rs.map((r) => ({ ...r, is_default: r.id === id })));
    setFeedback({ type: 'success', text: 'Default delivery address updated.' });
    router.refresh();
  }

  async function handleDelete(id: number) {
    const ok = await callApi({ action: 'delete', id });
    if (!ok) return;

    setRows((rs) => rs.filter((r) => r.id !== id));
    setConfirmDeleteId(null);
    setFeedback({ type: 'success', text: 'Address removed from your address book.' });
    router.refresh();
  }

  const defaultRow = rows.find((r) => r.is_default) ?? null;

  return (
    <div className="space-y-6 font-sans">
      {/* OVERVIEW BAR */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-abaca-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:p-5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-serif text-lg font-bold text-charcoal-900">
              Saved Delivery Locations
            </h2>
            <span className="rounded-full border border-abaca-200 bg-canvas px-2.5 py-0.5 font-sans tabular-nums text-xs font-bold text-charcoal-800">
              {rows.length}
            </span>
          </div>
          <p className="text-xs text-charcoal-500">
            {defaultRow
              ? `Your "${defaultRow.label}" address is automatically selected first during checkout.`
              : 'Add an address below so checkout is faster next time you order.'}
          </p>
        </div>

        {!adding && (
          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              setAdding(true);
            }}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-crimson-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-crimson-700"
          >
            <Plus size={15} aria-hidden="true" />
            <span>Add New Address</span>
          </button>
        )}
      </div>

      {/* FEEDBACK BANNER */}
      {feedback && (
        <div
          role="status"
          className={`flex items-start gap-3 rounded-xl border p-4 text-sm font-medium ${
            feedback.type === 'success'
              ? 'border-ochre-300 bg-ochre-50 text-ochre-900'
              : 'border-crimson-200 bg-crimson-50 text-crimson-800'
          }`}
        >
          <span className="mt-0.5 shrink-0">
            {feedback.type === 'success' ? (
              <CheckCircle2 size={18} aria-hidden="true" />
            ) : (
              <AlertTriangle size={18} aria-hidden="true" />
            )}
          </span>
          <p className="flex-1">{feedback.text}</p>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss message"
            className="rounded p-0.5 hover:bg-black/5"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* ADD NEW ADDRESS FORM */}
      {adding && (
        <section className="overflow-hidden rounded-2xl border border-ochre-300 bg-white shadow-sm">
          <div className="border-b border-abaca-100 bg-ochre-50/70 px-5 py-3.5">
            <h3 className="font-serif text-base font-bold text-charcoal-900">
              Add a Delivery Address
            </h3>
            <p className="text-xs text-charcoal-500">
              Include your street, barangay, municipality, and a nearby landmark to help couriers find you.
            </p>
          </div>

          <div className="space-y-4 p-5">
            {/* Label quick-pick pills */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-charcoal-800">
                Address Label
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {LABEL_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setForm({ ...form, label: preset })}
                    className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                      form.label === preset
                        ? 'border-crimson-600 bg-crimson-600 text-white'
                        : 'border-abaca-300 bg-canvas text-charcoal-700 hover:border-ochre-500 hover:bg-ochre-50'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
                <input
                  className="input !w-36 !py-1.5 !text-xs"
                  placeholder="Custom label..."
                  aria-label="Custom address label"
                  value={form.label}
                  onChange={(e) => setForm({ ...form, label: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-charcoal-800">
                  Recipient Full Name
                </label>
                <input
                  className="input"
                  placeholder="e.g. Juan Dela Cruz"
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="block text-xs font-bold text-charcoal-800">
                    Mobile Number
                  </label>
                  {form.phone.trim().length > 0 && (
                    <span
                      className={`text-[10px] font-bold ${
                        PHONE_RE.test(form.phone.trim()) ? 'text-ochre-700' : 'text-crimson-600'
                      }`}
                    >
                      {PHONE_RE.test(form.phone.trim()) ? '✓ Valid PH mobile' : 'Use 09xxxxxxxxx'}
                    </span>
                  )}
                </div>
                <input
                  className="input"
                  placeholder="09xxxxxxxxx"
                  inputMode="tel"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-charcoal-800">
                Complete Delivery Address *
              </label>
              <textarea
                className="input h-24 resize-y"
                placeholder="House/Purok No., Street, Barangay, Municipality, Province"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-charcoal-800">
                Landmark / Delivery Note (Optional)
              </label>
              <input
                className="input"
                placeholder="e.g. Across from Barangay Hall, green gate"
                value={form.landmark}
                onChange={(e) => setForm({ ...form, landmark: e.target.value })}
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-charcoal-800">
              <input
                type="checkbox"
                className="h-4 w-4 rounded accent-crimson-600"
                checked={form.is_default}
                onChange={(e) => setForm({ ...form, is_default: e.target.checked })}
              />
              <span>Set as my default delivery address</span>
            </label>

            <div className="flex flex-wrap gap-2 border-t border-abaca-100 pt-4">
              <button
                type="button"
                className="inline-flex items-center gap-1.5 rounded-xl bg-crimson-600 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-crimson-700 disabled:opacity-50"
                disabled={busy}
                onClick={handleAdd}
              >
                <Check size={14} aria-hidden="true" />
                <span>{busy ? 'Saving...' : 'Save Address'}</span>
              </button>
              <button
                type="button"
                disabled={busy}
                className="rounded-xl border border-abaca-300 bg-white px-4 py-2.5 text-xs font-bold text-charcoal-700 transition hover:bg-canvas"
                onClick={() => {
                  setAdding(false);
                  setFeedback(null);
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        </section>
      )}

      {/* SAVED ADDRESS CARDS */}
      {rows.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {rows.map((a) => {
            const isConfirmingDelete = confirmDeleteId === a.id;

            return (
              <article
                key={a.id}
                className={`flex flex-col justify-between rounded-2xl border p-5 shadow-xs transition hover:shadow-md ${
                  a.is_default
                    ? 'border-ochre-400 bg-ochre-50/40 ring-1 ring-ochre-300/60'
                    : 'border-abaca-200 bg-white'
                }`}
              >
                <div className="space-y-3">
                  {/* Card Top Row */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                          a.is_default
                            ? 'bg-ochre-600 text-white'
                            : 'bg-canvas text-ochre-800 border border-abaca-200'
                        }`}
                      >
                        {getLabelIcon(a.label)}
                      </span>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold text-charcoal-900">{a.label}</h3>
                          {a.is_default && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-ochre-300 bg-ochre-100 px-2 py-0.5 text-[10px] font-bold text-ochre-900">
                              <Star size={10} className="fill-ochre-700 text-ochre-700" aria-hidden="true" />
                              <span>Default</span>
                            </span>
                          )}
                        </div>
                        {a.full_name && (
                          <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-charcoal-700">
                            <UserRound size={12} className="text-abaca-700" aria-hidden="true" />
                            <span>{a.full_name}</span>
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Address Body */}
                  <div className="rounded-xl border border-abaca-100 bg-white/90 p-3.5 text-xs space-y-1.5">
                    <p className="text-sm font-medium leading-relaxed text-charcoal-900">
                      {a.address}
                    </p>
                    {a.phone && (
                      <p className="inline-flex items-center gap-1.5 text-charcoal-600">
                        <Phone size={12} className="text-ochre-700" aria-hidden="true" />
                        <span className="font-sans tabular-nums">{a.phone}</span>
                      </p>
                    )}
                    {a.landmark && (
                      <p className="flex items-start gap-1.5 text-abaca-700">
                        <MapPin size={12} className="mt-0.5 shrink-0 text-ochre-700" aria-hidden="true" />
                        <span>Landmark: {a.landmark}</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Card Action Bar */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-abaca-100 pt-3">
                  <div>
                    {!a.is_default ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleSetDefault(a.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-abaca-300 bg-white px-3 py-1.5 text-xs font-bold text-charcoal-800 transition hover:border-ochre-500 hover:bg-ochre-50 disabled:opacity-50"
                      >
                        <Star size={12} className="text-ochre-700" aria-hidden="true" />
                        <span>Set as Default</span>
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-ochre-800">
                        <CheckCircle2 size={13} aria-hidden="true" />
                        <span>Used automatically at checkout</span>
                      </span>
                    )}
                  </div>

                  {isConfirmingDelete ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDelete(a.id)}
                        className="rounded-lg bg-crimson-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-crimson-700 disabled:opacity-50"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded-lg border border-abaca-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-charcoal-700 hover:bg-canvas"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={`Delete ${a.label} address`}
                      onClick={() => setConfirmDeleteId(a.id)}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-abaca-700 transition hover:bg-crimson-50 hover:text-crimson-700 disabled:opacity-50"
                    >
                      <Trash2 size={14} aria-hidden="true" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        !adding && (
          <div className="rounded-2xl border border-dashed border-abaca-300 bg-white px-6 py-12 text-center">
            <MapPin size={36} className="mx-auto text-ochre-700" aria-hidden="true" />
            <h3 className="mt-3 font-serif text-lg font-bold text-charcoal-900">
              No saved delivery addresses yet
            </h3>
            <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-charcoal-500">
              Save your home, office, or family delivery address here so you don&apos;t have to type it again during checkout.
            </p>
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-crimson-600 px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-crimson-700"
            >
              <Plus size={14} aria-hidden="true" />
              <span>Add Your First Address</span>
            </button>
          </div>
        )
      )}
    </div>
  );
}
