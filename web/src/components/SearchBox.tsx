'use client';

import { useSearchParams, useRouter, usePathname } from 'next/navigation';
import { useState, useEffect } from 'react';
import { Search } from 'lucide-react';

const formClassName =
  'flex h-9 w-full min-w-0 items-stretch overflow-hidden rounded-lg border border-stone-300 bg-white transition focus-within:border-crimson-600 focus-within:ring-1 focus-within:ring-crimson-600';
const inputClassName =
  'h-9 w-full border-0 bg-transparent px-3 text-xs text-charcoal-900 placeholder:italic placeholder:text-stone-400 focus:outline-none focus:ring-0';
const buttonClassName =
  'flex h-9 w-9 shrink-0 items-center justify-center bg-crimson-700 text-white transition hover:bg-crimson-800 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white disabled:cursor-not-allowed disabled:bg-stone-200 disabled:text-stone-500 disabled:hover:bg-stone-200';

export function SearchFormFallback() {
  return (
    <form action="/customer/browse" method="get" role="search" className={formClassName}>
      <div className="min-w-0 flex-1">
        <input
          type="search"
          name="q"
          placeholder="Search..."
          aria-label="Search traditional crafts"
          className={inputClassName}
        />
      </div>
      <button type="submit" aria-label="Search" title="Search" disabled className={buttonClassName}>
        <Search size={16} aria-hidden="true" />
      </button>
    </form>
  );
}

// Header search input that pre-fills with the active query on results pages,
// and automatically restores all products when the search text is cleared.
export default function SearchBox() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const currentQ = params.get('q') ?? '';
  const [val, setVal] = useState(currentQ);

  useEffect(() => {
    setVal(currentQ);
  }, [currentQ]);

  function handleClearIfNeeded(newVal: string) {
    if (newVal.trim() === '' && currentQ !== '') {
      const sp = new URLSearchParams(params.toString());
      sp.delete('q');
      const qs = sp.toString();
      const targetUrl = pathname === '/customer/browse'
        ? (qs ? `/customer/browse?${qs}` : '/customer/browse')
        : '/customer/browse';
      router.push(targetUrl);
    }
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const nextVal = e.target.value;
    setVal(nextVal);
    handleClearIfNeeded(nextVal);
  }

  return (
    <form action="/customer/browse" method="get" role="search" className={formClassName}>
      <div className="min-w-0 flex-1">
        <input
          type="search"
          name="q"
          value={val}
          onChange={handleChange}
          placeholder="Search..."
          aria-label="Search traditional crafts"
          className={inputClassName}
        />
      </div>
      <button
        type="submit"
        aria-label="Search"
        title="Search"
        disabled={!val.trim()}
        className={buttonClassName}
      >
        <Search size={16} aria-hidden="true" />
      </button>
    </form>
  );
}
