'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BookOpen,
  CheckCircle2,
  LayoutGrid,
  ListTree,
  Package,
  Search,
  WandSparkles,
  X,
} from 'lucide-react';
import type { Product } from '@/lib/types';
import ArtisanProductCard from './ArtisanProductCard';
import ProductDetailModal from './ProductDetailModal';
import type { ProductOrderStats } from './ProductFullDataView';

type Filter = 'all' | 'active' | 'inactive' | 'workshops';
type ViewMode = 'browse' | 'expanded';

export default function ProductsClient({
  initial,
  ratings,
  orderStats,
}: {
  initial: Product[];
  ratings: Record<number, { avg: number; count: number }>;
  orderStats: Record<number, ProductOrderStats>;
}) {
  const router = useRouter();
  const [rows, setRows] = useState(initial);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('browse');
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);
  const [preview, setPreview] = useState<{ url: string; caption: string } | null>(null);

  useEffect(() => {
    setRows(initial);
  }, [initial]);

  useEffect(() => {
    if (!preview) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setPreview(null);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [preview]);

  const counts = useMemo(() => ({
    all: rows.length,
    active: rows.filter((row) => row.status === 'active').length,
    inactive: rows.filter((row) => row.status !== 'active').length,
    workshops: rows.filter((row) => row.has_tutorial).length,
  }), [rows]);

  const filteredRows = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesFilter = filter === 'all'
        || (filter === 'workshops' && row.has_tutorial)
        || (filter === 'active' && row.status === 'active')
        || (filter === 'inactive' && row.status !== 'active');
      const searchableValues = [
        String(row.id),
        row.name,
        row.category ?? '',
        row.description ?? '',
        row.materials_used ?? '',
        row.nfc_tag_id ?? '',
        row.tutorial_title ?? '',
        row.tutorial_location ?? '',
        ...(row.variations_data?.flatMap((v) => [v.name, v.typeLabel]) ?? []),
      ];
      const matchesQuery = !normalizedQuery ||
        searchableValues.some((value) => value.toLowerCase().includes(normalizedQuery));
      return matchesFilter && matchesQuery;
    });
  }, [filter, query, rows]);

  const selectedProduct = useMemo(
    () => (selectedProductId == null ? null : rows.find((row) => row.id === selectedProductId) ?? null),
    [rows, selectedProductId]
  );

  async function toggle(id: number) {
    setBusyId(id);
    setError('');
    try {
      const response = await fetch(`/api/artisan/products/${id}/toggle`, { method: 'POST' });
      if (!response.ok) throw new Error('The creation status could not be updated. Please try again.');
      setRows((currentRows) => currentRows.map((row) => (
        row.id === id && (row.status === 'active' || row.status === 'inactive')
          ? { ...row, status: row.status === 'active' ? 'inactive' : 'active' }
          : row
      )));
      router.refresh();
    } catch (cause) {
      console.error('[artisan-products] failed to change creation status:', cause);
      setError(cause instanceof Error ? cause.message : 'The creation status could not be updated. Please try again.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mt-6 space-y-6">
      <section aria-label="Creation summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { key: 'all' as const, label: 'All creations', value: counts.all, note: 'In your collection', Icon: Package },
          { key: 'active' as const, label: 'Published', value: counts.active, note: 'Visible in the marketplace', Icon: CheckCircle2 },
          { key: 'inactive' as const, label: 'Unpublished', value: counts.inactive, note: 'Only you can see these', Icon: WandSparkles },
          { key: 'workshops' as const, label: 'With workshops', value: counts.workshops, note: 'Share your knowledge', Icon: BookOpen },
        ].map(({ key, label, value, note, Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            aria-pressed={filter === key}
            className={`rounded-2xl border p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 ${filter === key ? 'border-ochre-400 bg-ochre-50/80' : 'border-abaca-200/80 bg-white/90'}`}
          >
            <div className="flex items-start justify-between gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-ochre-800 shadow-sm">
                <Icon size={19} aria-hidden="true" />
              </span>
              <span className="font-serif text-3xl font-bold text-brand-900">{value}</span>
            </div>
            <p className="mt-3 text-sm font-bold text-stone-800">{label}</p>
            <p className="mt-1 text-xs text-stone-500">{note}</p>
          </button>
        ))}
      </section>

      <section aria-label="Creation list" className="space-y-5">
        <div className="flex flex-col gap-3 rounded-2xl border border-abaca-200/80 bg-white/90 p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-serif text-xl font-bold text-brand-900">Your collection</h2>
            <p className="mt-1 text-xs text-stone-500">{filteredRows.length} {filteredRows.length === 1 ? 'creation' : 'creations'} shown</p>
          </div>
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div
              role="group"
              aria-label="Card display mode"
              className="inline-flex rounded-xl border border-abaca-200 bg-canvas p-1"
            >
              <button
                type="button"
                onClick={() => setViewMode('browse')}
                aria-pressed={viewMode === 'browse'}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                  viewMode === 'browse'
                    ? 'bg-white text-brand-900 shadow-xs'
                    : 'text-stone-600 hover:text-brand-900'
                }`}
              >
                <LayoutGrid size={14} aria-hidden="true" />
                Browse cards
              </button>
              <button
                type="button"
                onClick={() => setViewMode('expanded')}
                aria-pressed={viewMode === 'expanded'}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                  viewMode === 'expanded'
                    ? 'bg-white text-brand-900 shadow-xs'
                    : 'text-stone-600 hover:text-brand-900'
                }`}
              >
                <ListTree size={14} aria-hidden="true" />
                All data inline
              </button>
            </div>
            <label className="relative block w-full sm:w-64">
              <span className="sr-only">Search creations</span>
              <Search size={17} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
              <input
                className="input min-h-11 pl-10"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search name, category, NFC…"
              />
            </label>
          </div>
        </div>
        {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}

        {filteredRows.length > 0 && (
          <div
            className={
              viewMode === 'browse'
                ? 'grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
                : 'grid grid-cols-1 items-start gap-6 lg:grid-cols-2'
            }
          >
            {filteredRows.map((product) => (
              <ArtisanProductCard
                key={product.id}
                product={product}
                rating={ratings[product.id]}
                orderStats={orderStats[product.id]}
                busy={busyId === product.id}
                showFullInline={viewMode === 'expanded'}
                onToggleStatus={(id) => void toggle(id)}
                onOpenDetails={(item) => setSelectedProductId(item.id)}
                onPreviewImage={(url, caption) => setPreview({ url, caption })}
              />
            ))}
          </div>
        )}

        {rows.length === 0 && (
          <div className="rounded-2xl border border-abaca-200/80 bg-white/90 px-6 py-12 text-center shadow-sm">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-ochre-50 text-ochre-800">
              <Package size={24} aria-hidden="true" />
            </span>
            <h3 className="mt-4 font-serif text-xl font-bold text-brand-900">Your first creation starts here</h3>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-stone-500">
              Share your craft with the community by adding a piece to your collection.
            </p>
            <Link href="/artisan/products/new" className="btn-primary mt-5">Add a creation</Link>
          </div>
        )}
        {rows.length > 0 && filteredRows.length === 0 && (
          <div className="rounded-2xl border border-abaca-200/80 bg-white/90 px-6 py-10 text-center">
            <Search size={22} aria-hidden="true" className="mx-auto text-stone-400" />
            <h3 className="mt-3 font-semibold text-brand-900">No matching creations</h3>
            <p className="mt-1 text-sm text-stone-500">Try another search or choose a different group.</p>
            <button type="button" className="btn-outline mt-4" onClick={() => { setQuery(''); setFilter('all'); }}>
              Show all creations
            </button>
          </div>
        )}
      </section>

      {selectedProduct && (
        <ProductDetailModal
          product={selectedProduct}
          rating={ratings[selectedProduct.id]}
          orderStats={orderStats[selectedProduct.id]}
          busy={busyId === selectedProduct.id}
          onClose={() => setSelectedProductId(null)}
          onToggleStatus={(id) => void toggle(id)}
          onPreviewImage={(url, caption) => setPreview({ url, caption })}
        />
      )}

      {preview && (
        <div
          className="fixed inset-0 z-[180] flex items-center justify-center bg-charcoal-950/85 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setPreview(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={preview.caption}
            className="relative flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-abaca-300 bg-charcoal-950 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3 text-white">
              <p className="truncate text-sm font-semibold">{preview.caption}</p>
              <button
                type="button"
                onClick={() => setPreview(null)}
                aria-label="Close photo preview"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <div className="flex min-h-[260px] flex-1 items-center justify-center bg-black/40 p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={preview.url}
                alt={preview.caption}
                className="max-h-[75vh] w-auto max-w-full rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
