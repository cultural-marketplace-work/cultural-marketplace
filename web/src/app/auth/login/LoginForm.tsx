'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Eye, EyeOff, KeyRound, LogIn, Mail } from 'lucide-react';
import { LogoLoadingOverlay } from '@/components/LogoLoading';

export default function LoginForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();

    setBusy(true);
    setError('');

    let navigating = false;
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, rememberMe }),
      });
      const data = await res.json();

      if (data.status === 'success') {
        navigating = true;
        const params = new URLSearchParams(window.location.search);
        const nextPath = params.get('next');
        const safeNext =
          nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//')
            ? nextPath
            : data.redirect;
        window.location.replace(safeNext);
        return;
      } else {
        setError(data.message || 'Login failed.');
      }
    } catch {
      navigating = false;
      setError('Unable to connect. Please try again.');
    } finally {
      if (!navigating) setBusy(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className={busy ? 'space-y-4' : 'login-form-enter space-y-4'}
      aria-busy={busy}
    >
      {busy && <LogoLoadingOverlay message="Logging in…" dismissible={false} />}
      {error && (
        <p
          className="login-error-enter rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700"
          role="alert"
        >
          {error}
        </p>
      )}

      <div>
        <label htmlFor="login-email" className="mb-1 block text-xs font-medium text-stone-600">Email</label>
        <div className="group relative">
          <Mail
            size={17}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 transition-all duration-200 group-focus-within:scale-110 group-focus-within:text-[#9E0000] motion-reduce:transition-none"
            aria-hidden="true"
          />
          <input
            id="login-email"
            className="input !h-11 !rounded-md !py-0 !pl-10 !pr-3 !text-base"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
          />
        </div>
      </div>

      <div>
        <label htmlFor="login-password" className="mb-1 block text-xs font-medium text-stone-600">Password</label>
        <div className="group relative">
          <KeyRound
            size={17}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 transition-all duration-200 group-focus-within:scale-110 group-focus-within:text-[#9E0000] motion-reduce:transition-none"
            aria-hidden="true"
          />
          <input
            id="login-password"
            className="input !h-11 !rounded-md !py-0 !pl-10 !pr-10 !text-base"
            type={passwordVisible ? 'text' : 'password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
          />
          <button
            type="button"
            aria-label={passwordVisible ? 'Hide password' : 'Show password'}
            aria-pressed={passwordVisible}
            className="absolute inset-y-0 right-2 flex items-center rounded-md px-1 text-stone-500 transition-transform duration-150 hover:scale-110 hover:text-crimson-700 active:scale-95 motion-reduce:transition-none"
            onClick={() => setPasswordVisible((visible) => !visible)}
          >
            {passwordVisible ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        </div>
      </div>

      <label className="flex items-center gap-2 text-xs text-stone-600">
        <input
          type="checkbox"
          className="h-4 w-4 accent-[#8B0000] transition-transform duration-150 checked:scale-105 motion-reduce:transition-none"
          checked={rememberMe}
          onChange={(e) => setRememberMe(e.target.checked)}
        />
        <span>Remember me</span>
      </label>

      <button
        className="btn-primary group w-full !h-11 !min-h-0 !rounded-md !bg-[#9E0000] !px-3 !py-0 text-sm font-bold transition-all duration-200 hover:-translate-y-0.5 hover:!bg-[#8B0000] hover:shadow-md active:translate-y-0 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9E0000] disabled:opacity-60 motion-reduce:transition-none"
        disabled={busy}
        type="submit"
      >
        <span className="inline-flex items-center justify-center gap-2">
          <LogIn
            size={17}
            className="transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none"
            aria-hidden="true"
          />
          {busy ? 'Logging in…' : 'Log In'}
        </span>
      </button>

      <Link
        href="/"
        className="group mx-auto flex w-fit items-center gap-2 text-xs font-medium text-stone-600 transition-colors duration-200 hover:text-[#9E0000] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9E0000] motion-reduce:transition-none"
      >
        <ArrowLeft
          size={16}
          className="transition-transform duration-200 group-hover:-translate-x-0.5 motion-reduce:transition-none"
          aria-hidden="true"
        />
        <span>Return to Marketplace</span>
      </Link>
    </form>
  );
}
