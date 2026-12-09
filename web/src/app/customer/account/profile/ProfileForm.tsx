'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  Lock,
  MapPin,
  Phone,
  RotateCcw,
  Save,
  UserRound,
} from 'lucide-react';

export interface ProfileInitialData {
  name: string;
  email: string;
  phone?: string;
  location?: string;
  bio?: string;
  profile_picture?: string | null;
}

type ProfileMessage = { text: string; error?: boolean } | null;

const PHONE_RE = /^(09\d{9}|\+639\d{9})$/;

const labelClass = 'mb-1.5 block text-xs font-bold text-charcoal-800';
const fieldClass =
  'w-full rounded-xl border border-abaca-300 bg-white px-3.5 py-2.5 text-sm text-charcoal-900 outline-none transition placeholder:text-abaca-500 focus:border-ochre-600 focus:ring-2 focus:ring-ochre-500/20';

export default function ProfileForm({ initial }: { initial: ProfileInitialData }) {
  const router = useRouter();
  const [savedSnapshot, setSavedSnapshot] = useState({
    name: initial.name,
    phone: initial.phone ?? '',
    location: initial.location ?? '',
    bio: initial.bio ?? '',
  });
  const [form, setForm] = useState(savedSnapshot);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<ProfileMessage>(null);

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  const hasChanges =
    form.name !== savedSnapshot.name ||
    form.phone !== savedSnapshot.phone ||
    form.location !== savedSnapshot.location ||
    form.bio !== savedSnapshot.bio;

  const completion = useMemo(() => {
    const checks = [
      { label: 'Full Name', done: form.name.trim().length > 0 },
      { label: 'Mobile Number', done: form.phone.trim().length > 0 },
      { label: 'Location', done: form.location.trim().length > 0 },
      { label: 'About You', done: form.bio.trim().length > 0 },
    ];
    const doneCount = checks.filter((c) => c.done).length;
    return {
      checks,
      doneCount,
      total: checks.length,
      percent: Math.round((doneCount / checks.length) * 100),
    };
  }, [form]);

  async function save() {
    if (!form.name.trim()) {
      setMsg({ text: 'Please enter your full name.', error: true });
      return;
    }

    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch('/api/customer/account/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = (await res.json()) as { status?: string; message?: string };
      if (!res.ok || data.status !== 'success') {
        throw new Error(data.message || 'Could not save your profile.');
      }
      setSavedSnapshot(form);
      setMsg({ text: 'Your profile details were saved.' });
      router.refresh();
    } catch (error: unknown) {
      setMsg({
        text:
          error instanceof Error
            ? error.message
            : 'Could not save your profile. Please try again.',
        error: true,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="space-y-5 font-sans"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      {/* PROFILE COMPLETENESS OVERVIEW */}
      <div className="rounded-2xl border border-abaca-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-base font-bold text-charcoal-900">
              Profile Readiness
            </h2>
            <p className="mt-0.5 text-xs text-charcoal-500">
              Complete your contact details for smoother checkout and workshop confirmations.
            </p>
          </div>
          <span className="rounded-full border border-ochre-300 bg-ochre-50 px-3 py-1 font-sans tabular-nums text-xs font-bold text-ochre-900">
            {completion.doneCount}/{completion.total} completed ({completion.percent}%)
          </span>
        </div>

        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-ecru">
          <div
            className="h-full rounded-full bg-gradient-to-r from-crimson-600 to-ochre-600 transition-all duration-300"
            style={{ width: `${completion.percent}%` }}
          />
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {completion.checks.map((item) => (
            <span
              key={item.label}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold ${
                item.done
                  ? 'border-ochre-300 bg-ochre-50 text-ochre-900'
                  : 'border-abaca-200 bg-canvas text-abaca-700'
              }`}
            >
              {item.done && <CheckCircle2 size={11} aria-hidden="true" />}
              <span>{item.label}</span>
            </span>
          ))}
        </div>
      </div>

      {/* MAIN PERSONAL DETAILS CARD */}
      <div className="overflow-hidden rounded-2xl border border-abaca-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-abaca-100 bg-canvas/70 px-5 py-4 sm:px-7">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-ochre-200 bg-ochre-50 text-ochre-800">
              <UserRound size={19} aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-serif text-xl font-bold text-charcoal-900">
                Personal Details
              </h2>
              <p className="mt-0.5 text-xs text-charcoal-500 sm:text-sm">
                Keep your contact information current for orders and workshop bookings.
              </p>
            </div>
          </div>

          {hasChanges && (
            <span className="rounded-full border border-crimson-200 bg-crimson-50 px-2.5 py-1 text-[11px] font-bold text-crimson-700">
              Unsaved changes
            </span>
          )}
        </div>

        <div className="space-y-5 p-5 sm:p-7">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Email (Read-only) */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="customer-profile-email" className="text-xs font-bold text-charcoal-800">
                  Email Address
                </label>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-abaca-700">
                  <Lock size={10} aria-hidden="true" />
                  <span>Login Email</span>
                </span>
              </div>
              <input
                id="customer-profile-email"
                type="email"
                className={`${fieldClass} cursor-not-allowed bg-canvas text-abaca-700`}
                value={initial.email}
                disabled
              />
              <p className="mt-1.5 text-xs text-abaca-700">
                Used for login, receipts, and account notifications.
              </p>
            </div>

            {/* Full Name */}
            <div>
              <label htmlFor="customer-profile-name" className={labelClass}>
                Full Name *
              </label>
              <input
                id="customer-profile-name"
                className={fieldClass}
                autoComplete="name"
                maxLength={100}
                value={form.name}
                onChange={(event) => set('name', event.target.value)}
                placeholder="e.g. Juan Dela Cruz"
                required
              />
              <p className="mt-1.5 text-xs text-abaca-700">
                Appears on your orders, receipts, and workshop passes.
              </p>
            </div>

            {/* Phone Number */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="customer-profile-phone" className="inline-flex items-center gap-1 text-xs font-bold text-charcoal-800">
                  <Phone size={12} className="text-ochre-700" aria-hidden="true" />
                  <span>Mobile Number</span>
                </label>
                {form.phone.trim().length > 0 && (
                  <span
                    className={`text-[10px] font-bold ${
                      PHONE_RE.test(form.phone.trim()) ? 'text-ochre-700' : 'text-crimson-600'
                    }`}
                  >
                    {PHONE_RE.test(form.phone.trim()) ? '✓ Valid PH mobile' : 'Format: 09xxxxxxxxx'}
                  </span>
                )}
              </div>
              <input
                id="customer-profile-phone"
                type="tel"
                className={fieldClass}
                autoComplete="tel"
                maxLength={30}
                value={form.phone}
                onChange={(event) => set('phone', event.target.value)}
                placeholder="09XXXXXXXXX"
              />
              <p className="mt-1.5 text-xs text-abaca-700">
                Used for courier delivery updates and workshop coordination.
              </p>
            </div>

            {/* Location */}
            <div>
              <label htmlFor="customer-profile-location" className={`${labelClass} inline-flex items-center gap-1`}>
                <MapPin size={12} className="text-ochre-700" aria-hidden="true" />
                <span>Location or City</span>
              </label>
              <input
                id="customer-profile-location"
                className={fieldClass}
                autoComplete="address-level2"
                maxLength={100}
                value={form.location}
                onChange={(event) => set('location', event.target.value)}
                placeholder="e.g. Prosperidad, Agusan del Sur"
              />
              <p className="mt-1.5 text-xs text-abaca-700">
                Helps tailor nearby craft workshops and events.
              </p>
            </div>
          </div>

          {/* Bio */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="customer-profile-bio" className="text-xs font-bold text-charcoal-800">
                About You (Optional)
              </label>
              <span className="font-sans tabular-nums text-[11px] text-abaca-700">
                {form.bio.length}/1000
              </span>
            </div>
            <textarea
              id="customer-profile-bio"
              className={`${fieldClass} min-h-28 resize-y`}
              maxLength={1000}
              value={form.bio}
              onChange={(event) => set('bio', event.target.value)}
              placeholder="Share a little about yourself or your interest in Indigenous crafts and cultural heritage."
            />
          </div>

          {/* Feedback Message */}
          {msg && (
            <div
              role={msg.error ? 'alert' : 'status'}
              className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium ${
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
              <p>{msg.text}</p>
            </div>
          )}

          {/* Action Footer */}
          <div className="flex flex-col gap-3 border-t border-abaca-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <Link
              href="/customer/account/addresses"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-crimson-700 hover:underline"
            >
              <span>Manage saved delivery addresses</span>
            </Link>

            <div className="flex flex-wrap items-center gap-2">
              {hasChanges && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setForm(savedSnapshot);
                    setMsg(null);
                  }}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-abaca-300 bg-white px-4 py-2 text-xs font-bold text-charcoal-800 transition hover:bg-canvas disabled:opacity-50"
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  <span>Reset</span>
                </button>
              )}

              <button
                type="submit"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-crimson-600 px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-crimson-700 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ochre-500"
                disabled={busy}
              >
                <Save size={16} aria-hidden="true" />
                <span>{busy ? 'Saving…' : 'Save Profile'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
