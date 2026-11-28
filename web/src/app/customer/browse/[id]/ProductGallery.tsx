'use client';

import Image from 'next/image';
import { useEffect, useMemo, useState } from 'react';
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

  if (images.length === 0) {
    return (
      <div className="flex aspect-video items-center justify-center rounded-xl border border-[#D6D0C9] bg-[#FFF5E4] text-6xl">
        {hasTutorial ? '🧺' : '🧶'}
      </div>
    );
  }

  return (
    <div>
      <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-[#D6D0C9] bg-canvas">
        <Image
          src={current as string}
          alt={name}
          fill
          sizes="(max-width: 768px) 100vw, 340px"
          className={currentFit === 'contain' ? 'object-contain' : 'object-cover'}
          priority
        />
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
    </div>
  );
}