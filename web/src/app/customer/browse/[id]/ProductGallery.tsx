'use client';

import Image from 'next/image';
import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ShoppingBag, X, ZoomIn } from 'lucide-react';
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

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setExpanded(false);
    }

    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [expanded]);

  if (images.length === 0) {
    return (
      <div className="flex aspect-video items-center justify-center rounded-xl border border-[#D6D0C9] bg-[#FFF5E4]">
        {hasTutorial ? (
          <CalendarDays className="h-12 w-12 text-[#C5832B]" aria-hidden="true" />
        ) : (
          <ShoppingBag className="h-12 w-12 text-[#8B0000]" aria-hidden="true" />
        )}
      </div>
    );
  }

  return (
    <div>
      <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-[#D6D0C9] bg-canvas">
        <button
          type="button"
          onClick={() => setExpanded(true)}
          aria-label={`Enlarge photo of ${name}`}
          className="group absolute inset-0 cursor-zoom-in focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#8B0000]"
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
      </div>

      {images.length > 1 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {images.map((url, i) => (
            <button
              key={url}
              type="button"
              onClick={() => setActive(i)}
              aria-label={`Show photo ${i + 1}`}
              className={`relative h-9 w-9 overflow-hidden rounded-md border transition ${
                i === active
                  ? 'border-[#8B0000] ring-1 ring-[#8B0000]'
                  : 'border-[#D6D0C9] opacity-80 hover:opacity-100'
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