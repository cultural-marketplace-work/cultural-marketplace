'use client';

import Link from 'next/link';
import {
  ArrowUpRight,
  CalendarDays,
  Edit3,
  Eye,
  ShieldCheck,
  ShoppingBag,
  Tag,
} from 'lucide-react';
import type { Product } from '@/lib/types';
import ProductRating from '@/components/ProductRating';
import ProductFullDataView, {
  formatNfcStatus,
  getStatusMeta,
  type ProductOrderStats,
} from './ProductFullDataView';

export default function ArtisanProductCard({
  product,
  rating,
  orderStats,
  busy,
  showFullInline = false,
  onToggleStatus,
  onOpenDetails,
  onPreviewImage,
}: {
  product: Product;
  rating?: { avg: number; count: number };
  orderStats?: ProductOrderStats;
  busy: boolean;
  showFullInline?: boolean;
  onToggleStatus: (id: number) => void;
  onOpenDetails: (product: Product) => void;
  onPreviewImage: (url: string, caption: string) => void;
}) {
  const statusInfo = getStatusMeta(product.status);
  const cardImage =
    product.image_path ?? (product.has_tutorial ? product.tutorial_gallery?.[0] : null) ?? null;

  const subtitle =
    [product.tutorial_details?.category || product.category, product.materials_used]
      .filter((part, idx, arr) => Boolean(part?.trim()) && arr.indexOf(part) === idx)
      .join(' · ') || null;

  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-[#E6DDC8] bg-[#FFFDF6] shadow-xs transition-all duration-200 hover:-translate-y-1 hover:border-ochre-400 hover:shadow-md">
      {/* Clickable Cover Image matching customer/browse ProductCard */}
      <button
        type="button"
        onClick={() => onOpenDetails(product)}
        aria-label={`View all product details for ${product.name}`}
        className="relative block aspect-[3/2] w-full overflow-hidden bg-abaca-100/60 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-crimson-700"
      >
        {cardImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={cardImage}
            alt={product.name}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-abaca-100 to-canvas">
            {product.has_tutorial ? (
              <CalendarDays className="h-10 w-10 text-[#C5832B]" aria-hidden="true" />
            ) : (
              <ShoppingBag className="h-10 w-10 text-[#8B0000]" aria-hidden="true" />
            )}
          </div>
        )}

        <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
          {product.has_tutorial && (
            <span className="rounded-full bg-[#D9AD16] px-2.5 py-1 text-[10px] font-semibold text-white shadow-sm">
              Tutorial Available!
            </span>
          )}
          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold shadow-sm ${statusInfo.badgeClass}`}>
            {statusInfo.label}
          </span>
        </div>

        {product.nfc_tag_id && (
          <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-charcoal-900/90 px-2 py-1 text-[9px] font-bold text-ochre-300 shadow-sm backdrop-blur-xs">
            <ShieldCheck size={11} aria-hidden="true" />
            {product.nfc_tag_status === 'active'
              ? 'Verified NFC'
              : `NFC · ${formatNfcStatus(product.nfc_tag_status)}`}
          </span>
        )}
      </button>

      {/* Card Face matching customer/browse ProductCard typography & spacing */}
      <div className="flex flex-1 flex-col p-3 sm:p-4">
        <div className="min-w-0">
          <button
            type="button"
            onClick={() => onOpenDetails(product)}
            className="block w-full text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-crimson-700"
          >
            <h3 className="line-clamp-1 font-serif text-base font-bold text-[#45413D] transition-colors group-hover:text-crimson-700 sm:text-lg">
              {product.name}
            </h3>
          </button>

          {subtitle && (
            <p className="mt-0.5 line-clamp-1 text-[10px] font-medium text-[#C5832B]">
              {subtitle}
            </p>
          )}

          {product.description && (
            <div className="mt-2">
              <p className="text-[9px] font-medium text-stone-500">Description:</p>
              <p className="line-clamp-1 text-[10px] leading-snug text-stone-500">
                {product.description}
              </p>
            </div>
          )}

          <div className="mt-2">
            <ProductRating rating={rating} />
          </div>
        </div>

        <div className="mt-auto">
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="text-base font-bold text-[#A50000]">
              ₱{Number(product.price).toFixed(2)}
            </span>
            <span className="text-right text-[9px] text-stone-500">
              {product.has_variations && product.variations_data?.length
                ? `${product.variations_data.length} variants`
                : `${product.stock_quantity} pieces available`}
            </span>
          </div>

          {product.has_tutorial && (
            <div className="mt-1.5 border-t border-[#D8D1C4] pt-1.5">
              <h4 className="line-clamp-1 text-xs font-semibold text-[#45413D]">
                {product.tutorial_title || product.name}
              </h4>

              {product.tutorial_dates?.length ? (
                <div className="mt-1 space-y-0.5">
                  {product.tutorial_dates.slice(0, 2).map((session, index) => (
                    <p
                      key={`${session.date}-${index}`}
                      className="line-clamp-1 text-[8px] leading-tight text-stone-500"
                    >
                      {session.date}
                      {(session.location || product.tutorial_location) &&
                        ` | ${session.location || product.tutorial_location}`}
                    </p>
                  ))}
                </div>
              ) : product.tutorial_location ? (
                <p className="mt-1 line-clamp-1 text-[8px] leading-tight text-stone-500">
                  {product.tutorial_location}
                </p>
              ) : null}

              <div className="mt-1 flex items-baseline justify-between gap-2">
                <span className="text-[10px] font-bold text-[#C5832B]">
                  {product.tutorial_dates?.[0]?.price === 0
                    ? 'FREE / person'
                    : `₱${Number(product.tutorial_dates?.[0]?.price ?? 0).toFixed(2)} / person`}
                </span>
                {product.tutorial_dates?.[0]?.available_slots != null && (
                  <span className="text-right text-[9px] text-stone-500">
                    {product.tutorial_dates[0].available_slots} slots
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Expanded Inline Full Product Data (optional view mode) */}
        {showFullInline && (
          <div className="mt-3 border-t border-[#D8D1C4] pt-3">
            <ProductFullDataView
              product={product}
              orderStats={orderStats}
              onPreviewImage={onPreviewImage}
              compact
            />
          </div>
        )}
      </div>

      {/* Compact Artisan Card Footer */}
      <footer className="border-t border-[#E6DDC8] bg-[#FAF4E8]/70 px-3 py-2.5 sm:px-4">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onOpenDetails(product)}
            className="inline-flex min-h-9 items-center justify-center gap-1 rounded-lg border border-[#E6DDC8] bg-white px-2 text-[11px] font-semibold text-[#45413D] transition hover:border-ochre-400 hover:bg-ochre-50"
          >
            <Eye size={13} aria-hidden="true" />
            All data
          </button>
          <Link
            href={`/artisan/products/edit/${product.id}`}
            className="inline-flex min-h-9 items-center justify-center gap-1 rounded-lg border border-[#E6DDC8] bg-white px-2 text-[11px] font-semibold text-[#45413D] transition hover:border-ochre-400 hover:bg-ochre-50"
          >
            <Edit3 size={13} aria-hidden="true" />
            Edit
          </Link>
          <button
            type="button"
            disabled={busy || statusInfo.locked}
            title={statusInfo.locked ? 'This creation is awaiting admin moderation review.' : undefined}
            onClick={() => onToggleStatus(product.id)}
            className="inline-flex min-h-9 items-center justify-center rounded-lg border border-ochre-600/50 bg-white px-2 text-[11px] font-semibold text-[#45413D] transition hover:bg-ochre-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? 'Saving…' : statusInfo.toggleLabel}
          </button>
          <Link
            href={`/artisan/products/${product.id}/nfc`}
            className={`inline-flex min-h-9 items-center justify-center gap-1 rounded-lg px-2 text-[11px] font-semibold transition ${
              product.nfc_tag_id
                ? 'border border-[#E6DDC8] bg-white text-[#45413D] hover:border-ochre-400 hover:bg-ochre-50'
                : 'bg-crimson-600 text-white shadow-xs hover:bg-crimson-700'
            }`}
          >
            <Tag size={12} aria-hidden="true" />
            {product.nfc_tag_id ? 'NFC tag' : 'Register NFC'}
          </Link>
        </div>

        <div className="mt-2 flex items-center justify-between gap-2 text-[10px] text-stone-500">
          <span className="truncate font-mono">
            #{product.id} · {orderStats && orderStats.orderCount > 0 ? `${orderStats.orderCount} orders` : '0 orders'}
          </span>
          {product.status === 'active' ? (
            <Link
              href={`/customer/browse/${product.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-[#8B0000] hover:underline"
            >
              View live <ArrowUpRight size={11} aria-hidden="true" />
            </Link>
          ) : (
            <Link
              href={`/artisan/products/${product.id}/tutorial`}
              className="shrink-0 font-semibold text-[#C5832B] hover:underline"
            >
              {product.has_tutorial ? 'Tutorial' : '+ Tutorial'}
            </Link>
          )}
        </div>
      </footer>
    </article>
  );
}
