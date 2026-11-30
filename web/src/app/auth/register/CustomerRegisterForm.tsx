'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  Phone,
  RotateCw,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { LogoLoadingOverlay } from '@/components/LogoLoading';
import RegistrationRoleTabs from '@/components/RegistrationRoleTabs';
import RegistrationLegalConsent from './RegistrationLegalConsent';

type FieldState = 'empty' | 'valid' | 'invalid';

function mark(v: string, ok: boolean): FieldState {
  return v.trim() === '' ? 'empty' : ok ? 'valid' : 'invalid';
}

const RING: Record<FieldState, string> = {
  empty: '',
  valid: 'border-ochre-500 focus:border-ochre-500 focus:ring-ochre-500',
  invalid: 'border-crimson-400 focus:border-crimson-500 focus:ring-crimson-500',
};

const HINT: Record<FieldState, string> = {
  empty: 'text-stone-500',
  valid: 'text-ochre-800 font-semibold',
  invalid: 'text-crimson-600 font-medium',
};

const FIELD_ICON_CLASS =
  'pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-400 transition-all duration-200 group-focus-within:scale-110 group-focus-within:text-crimson-700 motion-reduce:transition-none';

export default function CustomerRegisterForm({
  termsAndConditions,
  privacyPolicy,
}: {
  termsAndConditions: string;
  privacyPolicy: string;
}) {
  const router = useRouter();

  const [step, setStep] = useState<1 | 2>(1);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [passwordConfirmationVisible, setPasswordConfirmationVisible] = useState(false);

  const [form, setForm] = useState({
    first_name: '',
    middle_name: '',
    no_middle_name: false,
    last_name: '',
    email: '',
    phone: '',
    password: '',
    password_confirmation: '',
    terms: false,
  });

  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  function set<K extends keyof typeof form>(
    k: K,
    v: (typeof form)[K]
  ) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  // Live validation
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email);
  const phoneOk = /^09\d{9}$/.test(form.phone.trim());
  const passOk = form.password.length >= 8;

  const matchOk =
    form.password_confirmation !== '' &&
    form.password_confirmation === form.password;

  const formValid = Boolean(
    form.first_name.trim() &&
    form.last_name.trim() &&
    emailOk &&
    phoneOk &&
    passOk &&
    matchOk &&
    form.terms
  );

  const emailState = mark(form.email, emailOk);
  const phoneState = mark(form.phone.trim(), phoneOk);
  const passState = mark(form.password, passOk);
  const matchState = mark(form.password_confirmation, matchOk);

  // Submit registration details
  async function submitDetails(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!formValid) {
      setError('Please fix the highlighted fields before continuing.');
      return;
    }

    setBusy(true);
    setError('');

    try {
      const res = await fetch('/api/auth/register-customer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });

      const data = await res.json();

      if (data.status === 'success') {
        setStep(2);
      } else {
        setError(data.message || 'Registration failed.');
      }
    } catch {
      setError('Unable to connect. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  // Verify OTP
  async function verifyOtp(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setBusy(true);
    setError('');

    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: form.email, otp }),
      });

      const data = await res.json();

      if (data.status === 'success') {
        router.push(data.redirect);
        router.refresh();
      } else {
        setError(data.message || 'Verification failed.');
      }
    } catch {
      setError('Unable to connect. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  // Resend OTP
  async function resend() {
    setInfo('');
    setError('');
    setBusy(true);

    try {
      const res = await fetch('/api/auth/register-customer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, resend: true }),
      });

      const data = await res.json();

      if (data.status === 'success') {
        setInfo(data.message || 'A new verification code has been sent.');
      } else {
        setError(data.message || 'Could not resend the code.');
      }
    } catch {
      setError('Unable to connect. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  // STEP 2: OTP Verification
  if (step === 2) {
    return (
      <form
        onSubmit={verifyOtp}
        className="registration-step-enter mx-auto mt-4 w-full min-w-0 space-y-4"
      >
        <p className="break-words rounded-lg border border-ochre-200 bg-ochre-50 px-3 py-2 text-xs font-medium text-charcoal-900">
          We emailed a 6-digit code to <b>{form.email}</b>. It may take a minute to arrive.
        </p>

        {error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </p>
        )}

        {info && (
          <p className="rounded-lg border border-ochre-200 bg-ochre-50 px-3 py-2 text-xs font-medium text-ochre-900">
            {info}
          </p>
        )}

        <div className="min-w-0">
          <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-stone-600">
            <ShieldCheck size={14} className="text-ochre-700" aria-hidden="true" />
            6-digit code
          </label>

          <input
            className="input !h-11 !min-h-0 w-full min-w-0 !rounded-md !px-3 !py-0 text-center !text-base tracking-[0.4em]"
            value={otp}
            onChange={(e) =>
              setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))
            }
            placeholder="••••••"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            required
          />

          <p className="mt-1 text-[10px] text-stone-500">
            The code expires in 10 minutes.
          </p>
        </div>

        <button
          className="btn-primary group !h-11 !min-h-0 w-full !rounded-md !px-3 !py-0 text-sm font-bold transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98] motion-reduce:transition-none"
          disabled={busy}
          type="submit"
        >
          <span className="inline-flex items-center justify-center gap-2">
            <ShieldCheck
              size={16}
              className="transition-transform duration-200 group-hover:scale-110 motion-reduce:transition-none"
              aria-hidden="true"
            />
            {busy ? 'Verifying…' : 'Verify & create account'}
          </span>
        </button>

        <button
          type="button"
          className="btn-outline group !h-11 !min-h-0 w-full !rounded-md !px-3 !py-0 text-sm font-semibold transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.98] motion-reduce:transition-none"
          onClick={resend}
          disabled={busy}
        >
          <span className="inline-flex items-center justify-center gap-2">
            <RotateCw
              size={15}
              className="transition-transform duration-300 group-hover:rotate-[-45deg] motion-reduce:transition-none"
              aria-hidden="true"
            />
            Resend code
          </span>
        </button>
      </form>
    );
  }

  // STEP 1: Registration Form
  return (
    <>
      <RegistrationRoleTabs activeRole="buyer" />
      <form
        onSubmit={submitDetails}
        className="registration-step-enter mx-auto mt-4 w-full min-w-0 space-y-4"
        noValidate
        aria-busy={busy}
      >
        {busy && <LogoLoadingOverlay message="Creating your account…" />}
        {error && (
          <p className="registration-feedback-enter rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </p>
        )}

      {/* Name */}
      <div className="grid min-w-0 grid-cols-2 gap-2">
        <div className="min-w-0">
          <label className="mb-1 block text-xs font-medium text-stone-600">
            First name
          </label>

          <div className="group relative">
            <UserRound size={14} className={FIELD_ICON_CLASS} aria-hidden="true" />
            <input
              className="input !h-8 !min-h-0 w-full min-w-0 !rounded-md !py-0 !pl-8 !pr-2 !text-base"
              value={form.first_name}
              onChange={(e) => set('first_name', e.target.value)}
              autoComplete="given-name"
              required
            />
          </div>
        </div>

        <div className="min-w-0">
          <label className="mb-1 block text-xs font-medium text-stone-600">
            Middle name
          </label>

          <div className="group relative">
            <UserRound size={14} className={FIELD_ICON_CLASS} aria-hidden="true" />
            <input
              className="input !h-8 !min-h-0 w-full min-w-0 !rounded-md !py-0 !pl-8 !pr-2 !text-base"
              value={form.middle_name}
              onChange={(e) => set('middle_name', e.target.value)}
              autoComplete="additional-name"
              maxLength={100}
              disabled={form.no_middle_name}
            />
          </div>
          <label className="mt-1 flex items-center gap-2 text-[10px] leading-snug text-stone-600">
            <input
              type="checkbox"
              checked={form.no_middle_name}
              onChange={(e) => {
                set('no_middle_name', e.target.checked);
                if (e.target.checked) set('middle_name', '');
              }}
              className="h-4 w-4 shrink-0 accent-crimson-600 transition-transform duration-150 checked:scale-105 motion-reduce:transition-none"
            />
            I don&apos;t have a middle name
          </label>
        </div>

        <div className="col-span-2 min-w-0">
          <label className="mb-1 block text-xs font-medium text-stone-600">
            Last name
          </label>

          <div className="group relative">
            <UserRound size={14} className={FIELD_ICON_CLASS} aria-hidden="true" />
            <input
              className="input !h-8 !min-h-0 w-full min-w-0 !rounded-md !py-0 !pl-8 !pr-2 !text-base"
              value={form.last_name}
              onChange={(e) => set('last_name', e.target.value)}
              autoComplete="family-name"
              required
            />
          </div>
        </div>
      </div>

      {/* Email */}
      <div className="min-w-0">
        <label className="mb-1 block text-xs font-medium text-stone-600">
          Email
        </label>

        <div className="group relative">
          <Mail size={14} className={FIELD_ICON_CLASS} aria-hidden="true" />
          <input
            className={`input !h-8 !min-h-0 w-full min-w-0 !rounded-md !py-0 !pl-8 !pr-3 !text-base ${RING[emailState]}`}
            type="email"
            value={form.email}
            onChange={(e) => set('email', e.target.value)}
            autoComplete="email"
            required
          />
        </div>

        {emailState !== 'empty' && (
          <p className={`mt-1 text-[10px] leading-snug transition-colors duration-200 motion-reduce:transition-none ${HINT[emailState]}`}>
            {emailOk
              ? 'Looks good ✓'
              : 'Please use a full address, e.g. you@example.com'}
          </p>
        )}
      </div>

      {/* Mobile Number */}
      <div className="min-w-0">
        <label className="mb-1 block text-xs font-medium text-stone-600">
          Mobile number
        </label>

        <div className="group relative">
          <Phone size={14} className={FIELD_ICON_CLASS} aria-hidden="true" />
          <input
            className={`input !h-8 !min-h-0 w-full min-w-0 !rounded-md !py-0 !pl-8 !pr-3 !text-base ${RING[phoneState]}`}
            type="tel"
            value={form.phone}
            onChange={(e) => set('phone', e.target.value)}
            inputMode="numeric"
            autoComplete="tel"
            maxLength={11}
            required
          />
        </div>

        <p className={`mt-1 text-[10px] leading-snug transition-colors duration-200 motion-reduce:transition-none ${HINT[phoneState]}`}>
          {phoneOk
            ? 'Looks good ✓'
            : '11 digits starting with 09 — we use this for delivery coordination'}
        </p>
      </div>

      {/* Password and Confirmation */}
      <div className="grid min-w-0 grid-cols-2 gap-2">
        <div className="min-w-0">
          <label className="mb-1 block text-xs font-medium text-stone-600">
            Password
          </label>

          <div className="group relative">
            <KeyRound size={14} className={FIELD_ICON_CLASS} aria-hidden="true" />
            <input
              className={`input !h-8 !min-h-0 w-full min-w-0 !rounded-md !py-0 !pl-8 !pr-9 !text-base ${RING[passState]}`}
              type={passwordVisible ? 'text' : 'password'}
              value={form.password}
              onChange={(e) => set('password', e.target.value)}
              autoComplete="new-password"
              required
            />
            <button
              type="button"
              aria-label={passwordVisible ? 'Hide password' : 'Show password'}
              aria-pressed={passwordVisible}
              className="absolute inset-y-0 right-1 flex items-center rounded-md px-1 text-stone-500 transition-transform duration-150 hover:scale-110 hover:text-crimson-700 active:scale-95 motion-reduce:transition-none"
              onClick={() => setPasswordVisible((visible) => !visible)}
            >
              {passwordVisible ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>

          <p className={`mt-1 text-[10px] leading-snug transition-colors duration-200 motion-reduce:transition-none ${HINT[passState]}`}>
            {passOk ? 'Looks good ✓' : 'Must be 8+ characters'}
          </p>
        </div>

        <div className="min-w-0">
          <label className="mb-1 block text-xs font-medium text-stone-600">
            Confirm password
          </label>

          <div className="group relative">
            <KeyRound size={14} className={FIELD_ICON_CLASS} aria-hidden="true" />
            <input
              className={`input !h-8 !min-h-0 w-full min-w-0 !rounded-md !py-0 !pl-8 !pr-9 !text-base ${RING[matchState]}`}
              type={passwordConfirmationVisible ? 'text' : 'password'}
              value={form.password_confirmation}
              onChange={(e) =>
                set('password_confirmation', e.target.value)
              }
              autoComplete="new-password"
              required
            />
            <button
              type="button"
              aria-label={passwordConfirmationVisible ? 'Hide confirmation password' : 'Show confirmation password'}
              aria-pressed={passwordConfirmationVisible}
              className="absolute inset-y-0 right-1 flex items-center rounded-md px-1 text-stone-500 transition-transform duration-150 hover:scale-110 hover:text-crimson-700 active:scale-95 motion-reduce:transition-none"
              onClick={() => setPasswordConfirmationVisible((visible) => !visible)}
            >
              {passwordConfirmationVisible ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>

          <p className={`mt-1 text-[10px] leading-snug transition-colors duration-200 motion-reduce:transition-none ${HINT[matchState]}`}>
            {matchOk
              ? 'Passwords match ✓'
              : form.password_confirmation
                ? "Passwords don't match yet"
                : 'Re-enter your password'}
          </p>
        </div>
      </div>

      <RegistrationLegalConsent
        checked={form.terms}
        onChange={(checked) => set('terms', checked)}
        termsAndConditions={termsAndConditions}
        privacyPolicy={privacyPolicy}
      />

      {/* Submit */}
      <button
        className="btn-primary group !h-11 !min-h-0 w-full !rounded-md !px-3 !py-0 text-sm font-bold transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98] motion-reduce:transition-none"
        disabled={busy}
        type="submit"
      >
        <span className="inline-flex items-center justify-center gap-2">
          {busy ? 'Creating your account…' : 'Continue'}
          <ArrowRight
            size={16}
            className="transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none"
            aria-hidden="true"
          />
        </span>
      </button>

      </form>
    </>
  );
}
