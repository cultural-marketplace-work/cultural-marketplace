'use client';

import Image from 'next/image';
import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, ShoppingBag, X, ZoomIn } from 'lucide-react';
import { useProductVariationImage } from './ProductVariationImageContext';

export default function ProductGallery({
  main, gallery, name, hasTutorial,
}: {
  main: string | null;
  gallery: string[] | null;
  name: string;
  hasTutorial: boolean;
}) {
  const images = useMemo(
    () => [main, ...(gallery ?? [])].filter((x): x is string => Boolean(x)),
    [main, gallery]
  );
  const [active, setActive] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const { selectedImage, selectedImageFit } = useProductVariationImage();
  const current = images[active] ?? null;
  const currentFit = current === selectedImage ? selectedImageFit : 'cover';

  useEffect(() => {
    if (!selectedImage) {
      setActive(0);
      return;
    }

    const selectedIndex = images.indexOf(selectedImage);
    if (selectedIndex >= 0) setActive(selectedIndex);
  }, [images, selectedImage]);

  useEffect(() => {
    if (!expanded) return;

    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setExpanded(false);
      if (images.length > 1 && event.key === 'ArrowRight') {
        setActive((prev) => (prev + 1) % images.length);
      }
      if (images.length > 1 && event.key === 'ArrowLeft') {
        setActive((prev) => (prev - 1 + images.length) % images.length);
      }
    }

    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [expanded, images.length]);

  if (images.length === 0) {
    return (
      <div className="flex aspect-video items-center justify-center rounded-xl border border-abaca-200 bg-ochre-50">
        {hasTutorial ? (
          <CalendarDays className="h-12 w-12 text-ochre-600" aria-hidden="true" />
        ) : (
          <ShoppingBag className="h-12 w-12 text-crimson-700" aria-hidden="true" />
        )}
      </div>
    );
  }

  const showPrev = () => setActive((prev) => (prev - 1 + images.length) % images.length);
  const showNext = () => setActive((prev) => (prev + 1) % images.length);

  return (
    <div>
      <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-abaca-200 bg-canvas">
        <button
          type="button"
          onClick={() => setExpanded(true)}
          aria-label={`Enlarge photo of ${name}`}
          className="group absolute inset-0 cursor-zoom-in focus-visible:outline focus-visible:outline-2 focus-visible:outline-crimson-700"
        >
          <Image
            src={current}
            alt={name}
            fill
            sizes="(max-width: 768px) 100vw, 340px"
            className={currentFit === 'contain' ? 'object-contain' : 'object-cover'}
            priority
          />
          <span className="absolute bottom-2 right-2 inline-flex items-center gap-1.5 rounded-lg bg-charcoal-950/75 px-2.5 py-1.5 text-xs font-semibold text-white opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
            <ZoomIn size={14} aria-hidden="true" />
            Enlarge
          </span>
        </button>

        {images.length > 1 && (
          <>
            <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-charcoal-950/70 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-white">
              {active + 1} / {images.length}
            </span>
            <button
              type="button"
              onClick={showPrev}
              aria-label="Previous photo"
              className="absolute left-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-charcoal-900 shadow-sm transition hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-crimson-700"
            >
              <ChevronLeft size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={showNext}
              aria-label="Next photo"
              className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-charcoal-900 shadow-sm transition hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-crimson-700"
            >
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </>
        )}
      </div>

      {images.length > 1 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {images.map((url, i) => (
            <button
              key={url}
              type="button"
              onClick={() => setActive(i)}
              aria-label={`Show photo ${i + 1}`}
              aria-current={i === active ? 'true' : undefined}
              className={`relative h-9 w-9 overflow-hidden rounded-md border transition ${
                i === active
                  ? 'border-crimson-700 ring-1 ring-crimson-700'
                  : 'border-abaca-200 opacity-80 hover:opacity-100'
              }`}
            >
              <Image src={url} alt="" fill sizes="36px" className="object-cover" />
            </button>
          ))}
        </div>
      )}

      {expanded && current && (
        <div
          className="fixed inset-0 z-[180] flex items-center justify-center bg-charcoal-950/90 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setExpanded(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Enlarged photo of ${name}`}
            className="relative h-[min(85vh,1000px)] w-full max-w-6xl"
          >
            <Image
              src={current}
              alt={name}
              fill
              sizes="100vw"
              className="object-contain"
              priority
            />
            {images.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={showPrev}
                  aria-label="Previous photo"
                  className="absolute left-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-charcoal-900 shadow-lg transition hover:bg-white"
                >
                  <ChevronLeft size={20} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={showNext}
                  aria-label="Next photo"
                  className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-charcoal-900 shadow-lg transition hover:bg-white"
                >
                  <ChevronRight size={20} aria-hidden="true" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setExpanded(false)}
              aria-label="Close enlarged photo"
              className="absolute right-0 top-0 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-white/95 text-charcoal-900 shadow-lg transition hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <X size={21} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
