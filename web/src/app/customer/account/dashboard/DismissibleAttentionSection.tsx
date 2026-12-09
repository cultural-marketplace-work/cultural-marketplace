'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, CircleAlert, X } from 'lucide-react';

type AttentionItem = {
  key: string;
  text: string;
  cta: string;
  href: string;
  cls: string;
};

export default function DismissibleAttentionSection({ items }: { items: AttentionItem[] }) {
  const [dismissedKeys, setDismissedKeys] = useState<Set<string>>(() => new Set());
  const visibleItems = items.filter((item) => !dismissedKeys.has(item.key));

  function dismiss(key: string) {
    setDismissedKeys((previous) => new Set(previous).add(key));
  }

  return (
    <section
      aria-labelledby="attention-title"
      className="rounded-2xl border border-abaca-200 bg-white p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-ochre-200 bg-ochre-50 text-ochre-800">
            <CircleAlert size={19} aria-hidden="true" />
          </span>
          <div>
            <h2 id="attention-title" className="font-serif text-lg font-bold text-charcoal-900 sm:text-xl">
              Needs Your Attention
              {visibleItems.length > 0 && (
                <span className="ml-2 inline-flex min-w-6 items-center justify-center rounded-full bg-crimson-600 px-2 py-0.5 align-middle font-mono text-xs font-bold text-white">
                  {visibleItems.length}
                </span>
              )}
            </h2>
            <p className="mt-0.5 text-xs text-charcoal-500">
              Payments, upcoming workshops, deliveries, or reviews ready for your next step.
            </p>
          </div>
        </div>
      </div>

      {visibleItems.length > 0 ? (
        <ul className="mt-4 space-y-2.5">
          {visibleItems.map((item) => (
            <li
              key={item.key}
              className={`flex flex-col items-start justify-between gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:p-4 ${item.cls}`}
            >
              <p className="min-w-0 flex-1 text-xs font-semibold leading-relaxed sm:text-sm">
                {item.text}
              </p>
              <div className="flex w-full shrink-0 items-center justify-between gap-2 sm:w-auto sm:justify-end">
                <Link
                  href={item.href}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-current bg-white/85 px-3.5 py-2 text-xs font-bold transition hover:bg-white"
                >
                  <span>{item.cta}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => dismiss(item.key)}
                  aria-label={`Dismiss: ${item.text}`}
                  title="Dismiss"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-current/30 bg-white/70 transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-4 flex items-center gap-3 rounded-xl border border-ochre-200 bg-ochre-50/70 p-4 text-xs font-semibold text-ochre-900 sm:text-sm">
          <CheckCircle2 size={18} className="shrink-0 text-ochre-700" aria-hidden="true" />
          <p>You&apos;re all caught up! Nothing requires action right now.</p>
        </div>
      )}
    </section>
  );
}
