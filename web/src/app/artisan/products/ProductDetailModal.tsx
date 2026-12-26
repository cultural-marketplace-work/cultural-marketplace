'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { ArrowUpRight, CalendarDays, Edit3, ShieldCheck, ShoppingBag, Tag, X } from 'lucide-react';
import type { Product } from '@/lib/types';
import ProductRating from '@/components/ProductRating';
import ProductFullDataView, {
  getStatusMeta,
  peso,
  type ProductOrderStats,
} from './ProductFullDataView';

export default function ProductDetailModal({
  product,
  rating,
  orderStats,
  busy,
  onClose,
  onToggleStatus,
  onPreviewImage,
}: {
  product: Product;
  rating?: { avg: number; count: number };
  orderStats?: ProductOrderStats;
  busy: boolean;
  onClose: () => void;
  onToggleStatus: (id: number) => void;
  onPreviewImage: (url: string, caption: string) => void;
}) {
  const statusInfo = getStatusMeta(product.status);
  const cardImage =
    product.image_path ?? (product.has_tutorial ? product.tutorial_gallery?.[0] : null) ?? null;

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[170] flex items-center justify-center overflow-y-auto bg-charcoal-950/75 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby={`product-modal-title-${product.id}`}
        className="my-auto flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#E6DDC8] bg-[#FFFDF6] shadow-2xl"
      >
        <header className="flex items-start justify-between gap-3 border-b border-[#E6DDC8] bg-white px-4 py-3.5 sm:px-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${statusInfo.badgeClass}`}>
                {statusInfo.label}
              </span>
              {product.has_tutorial && (
                <span className="rounded-full bg-[#D9AD16] px-2.5 py-0.5 text-[10px] font-semibold text-white">
                  Tutorial Available!
                </span>
              )}
              {product.nfc_tag_id && (
                <span className="inline-flex items-center gap-1 rounded-full bg-charcoal-900 px-2 py-0.5 text-[10px] font-bold text-ochre-300">
                  <ShieldCheck size={11} aria-hidden="true" />
                  Verified NFC
                </span>
              )}
            </div>
            <h2
              id={`product-modal-title-${product.id}`}
              className="mt-1.5 break-words font-serif text-xl font-bold text-[#45413D] sm:text-2xl"
            >
              {product.name}
            </h2>
            {product.category && (
              <p className="mt-0.5 text-xs font-medium text-[#C5832B]">{product.category}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product details"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-charcoal-600 transition hover:bg-canvas hover:text-charcoal-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-crimson-700"
          >
            <X size={19} aria-hidden="true" />
          </button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
          <div className="grid gap-4 rounded-2xl border border-[#E6DDC8] bg-white p-3.5 sm:grid-cols-[200px_1fr]">
            <div className="relative aspect-[3/2] w-full overflow-hidden rounded-xl bg-abaca-100/60 sm:aspect-auto sm:h-full sm:min-h-[130px]">
              {cardImage ? (
                <button
                  type="button"
                  onClick={() => onPreviewImage(cardImage, `${product.name} — Cover photo`)}
                  className="h-full w-full cursor-zoom-in"
                  aria-label={`Enlarge cover photo for ${product.name}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={cardImage}
                    alt={product.name}
                    className="h-full w-full object-cover"
                  />
                </button>
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-abaca-100 to-canvas">
                  {product.has_tutorial ? (
                    <CalendarDays className="h-8 w-8 text-[#C5832B]" aria-hidden="true" />
                  ) : (
                    <ShoppingBag className="h-8 w-8 text-[#8B0000]" aria-hidden="true" />
                  )}
                </div>
              )}
            </div>
            <div className="flex flex-col justify-between gap-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-2xl font-bold text-[#A50000]">{peso(product.price)}</span>
                <span className="text-xs font-semibold text-stone-600">
                  {product.stock_quantity} {product.stock_quantity === 1 ? 'piece' : 'pieces'} available
                </span>
              </div>
              <ProductRating rating={rating} size={11} />
              <p className="text-xs text-stone-500">
                Complete details stored for this creation, including media, variations, NFC authenticity, and workshop schedule.
              </p>
            </div>
          </div>

          <ProductFullDataView
            product={product}
            orderStats={orderStats}
            onPreviewImage={onPreviewImage}
          />
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6DDC8] bg-white px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="btn-outline min-h-9 px-3 text-xs disabled:cursor-not-allowed disabled:opacity-50"
              disabled={busy || statusInfo.locked}
              onClick={() => onToggleStatus(product.id)}
            >
              {busy ? 'Saving…' : statusInfo.toggleLabel}
            </button>
            <Link
              className="btn-outline min-h-9 px-3 text-xs"
              href={`/artisan/products/edit/${product.id}`}
            >
              <Edit3 size={13} aria-hidden="true" />
              Edit creation
            </Link>
            <Link
              className={product.nfc_tag_id ? 'btn-outline min-h-9 px-3 text-xs' : 'btn-primary min-h-9 px-3 text-xs'}
              href={`/artisan/products/${product.id}/nfc`}
            >
              <Tag size={13} aria-hidden="true" />
              {product.nfc_tag_id ? 'NFC tag' : 'Register NFC'}
            </Link>
            <Link
              className="btn-outline min-h-9 px-3 text-xs"
              href={`/artisan/products/${product.id}/tutorial`}
            >
              <CalendarDays size={13} aria-hidden="true" />
              {product.has_tutorial ? 'Tutorial' : 'Add tutorial'}
            </Link>
          </div>
          {product.status === 'active' && (
            <Link
              href={`/customer/browse/${product.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-crimson-700 hover:bg-crimson-50"
            >
              View live listing
              <ArrowUpRight size={13} aria-hidden="true" />
            </Link>
          )}
        </footer>
      </section>
    </div>
  );
}
