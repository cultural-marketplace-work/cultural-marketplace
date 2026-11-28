'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';

interface ProductVariationImageContextValue {
  selectedImage: string | null;
  setSelectedImage: (image: string | null) => void;
  selectedImageFit: 'cover' | 'contain';
  setSelectedImageFit: (fit: 'cover' | 'contain') => void;
}

const ProductVariationImageContext = createContext<ProductVariationImageContextValue | null>(null);

export function ProductVariationImageProvider({ children }: { children: ReactNode }) {
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [selectedImageFit, setSelectedImageFit] = useState<'cover' | 'contain'>('cover');

  return (
    <ProductVariationImageContext.Provider value={{
      selectedImage,
      setSelectedImage,
      selectedImageFit,
      setSelectedImageFit,
    }}>
      {children}
    </ProductVariationImageContext.Provider>
  );
}

export function useProductVariationImage() {
  const context = useContext(ProductVariationImageContext);
  if (!context) throw new Error('Product variation image context is missing.');
  return context;
}
