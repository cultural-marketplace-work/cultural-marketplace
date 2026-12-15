'use client';

import { Sparkles } from 'lucide-react';
import { useArtisanLanguage } from '@/components/ArtisanLanguageProvider';

export default function NewProductHeader() {
  const { t } = useArtisanLanguage();

  return (
    <section className="relative isolate overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-[#4b1717] via-[#7f2422] to-[#9E2A2B] px-5 py-6 text-white shadow-lg sm:px-8 sm:py-7">
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 opacity-[0.12]"
        style={{ backgroundImage: "url('/images/kalinga-weave.svg')", backgroundSize: '240px' }}
      />
      <div
        aria-hidden="true"
        className="absolute -right-16 -top-24 -z-10 h-64 w-64 rounded-full border border-white/10"
      />
      <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-ochre-200">
        <Sparkles size={14} aria-hidden="true" />
        {t('Traditional Crafting · New Listing')}
      </p>
      <h1 className="mt-2 font-serif text-2xl font-bold leading-tight sm:text-3xl">
        {t('Share your craft with buyers')}
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-white/85">
        {t('Follow the 3 easy steps below. Take your time — you can always update your craft anytime.')}
      </p>
    </section>
  );
}
