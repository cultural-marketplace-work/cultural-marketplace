'use client';

import { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CircleHelp,
  Flower2,
  Gem,
  Handbag,
  Layers,
  Leaf,
  LoaderCircle,
  Minus,
  Package,
  Palette,
  Plus,
  Save,
  ScrollText,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
  Trees,
  type LucideIcon,
} from 'lucide-react';
import type { Variation } from '@/lib/types';
import { LogoLoadingOverlay } from '@/components/LogoLoading';
import { useArtisanLanguage } from '@/components/ArtisanLanguageProvider';
import { compressImage } from '@/lib/imageCompress';
import { useToast } from '@/components/Toast';
import ProductPhotoEditor from './ProductPhotoEditor';

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

interface FormState {
  name: string;
  description: string;
  price: string;
  stock_quantity: string;
  category: string;
  materials_used: string;
}

const STANDARD_VARIATION_TYPES = [
  { type: 'size', typeLabel: 'Size' },
  { type: 'color', typeLabel: 'Color' },
  { type: 'material', typeLabel: 'Material' },
  { type: 'pattern', typeLabel: 'Pattern' },
  { type: 'others', typeLabel: 'Other' },
];

const QUICK_MATERIALS = [
  'Abaca fiber',
  'Bamboo',
  'Rattan',
  'Uway vine',
  'Wood',
  'Glass beads',
  'Natural dyes',
  'Buri palm',
];

function getCategoryIcon(name: string): LucideIcon {
  const key = name.toLowerCase();
  if (key.includes('weav') || key.includes('textile') || key.includes('cloth')) return Sparkles;
  if (key.includes('basket')) return Flower2;
  if (key.includes('bead') || key.includes('jewelry') || key.includes('leather')) return Gem;
  if (key.includes('embroider')) return Palette;
  if (key.includes('bamboo') || key.includes('wood') || key.includes('carv')) return Trees;
  if (key.includes('uway') || key.includes('abaca') || key.includes('vine')) return Leaf;
  if (key.includes('bag')) return Handbag;
  return ShoppingBag;
}

function parseMaterialList(raw: string): string[] {
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export default function ProductForm({
  mode,
  productId,
  categories,
  initial,
  initialHasVariations,
  initialVariations,
}: {
  mode: 'create' | 'edit';
  productId?: number;
  categories: Array<{ id: number; name: string }>;
  initial?: Partial<FormState>;
  initialHasVariations?: boolean;
  initialVariations?: Variation[];
}) {
  const { t } = useArtisanLanguage();
  const initialCat = (initial?.category ?? '').trim();
  const legacyCat =
    initialCat && !categories.some((c) => c.name.toLowerCase() === initialCat.toLowerCase())
      ? initialCat
      : null;
  const toast = useToast();

  const [form, setForm] = useState<FormState>({
    name: '',
    description: '',
    price: '',
    stock_quantity: '1',
    category: '',
    materials_used: '',
    ...initial,
  });

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [hasVariations, setHasVariations] = useState(initialHasVariations ?? false);
  const [variations, setVariations] = useState<Variation[]>(initialVariations ?? []);
  const [variationPhotoFiles, setVariationPhotoFiles] = useState<Array<File | null>>(
    () => initialVariations?.map(() => null) ?? []
  );
  const [openVariationPhotos, setOpenVariationPhotos] = useState<Record<number, boolean>>({});
  const [isCustomCategory, setIsCustomCategory] = useState(false);
  const [customCategory, setCustomCategory] = useState('');

  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [createdProductId, setCreatedProductId] = useState<number | null>(null);
  const [hasUploadedCover, setHasUploadedCover] = useState(false);
  const [galleryPhotos, setGalleryPhotos] = useState<File[]>([]);

  function reportError(message: string) {
    setError(message);
    toast.error(message);
  }

  function set<K extends keyof FormState>(k: K, v: FormState[K]) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  function toggleMaterialChip(material: string) {
    const existing = parseMaterialList(form.materials_used);
    const has = existing.some((item) => item.toLowerCase() === material.toLowerCase());
    const next = has
      ? existing.filter((item) => item.toLowerCase() !== material.toLowerCase())
      : [...existing, material];
    set('materials_used', next.join(', '));
  }

  function adjustStock(delta: number) {
    const current = Number.parseInt(form.stock_quantity || '0', 10);
    const base = Number.isFinite(current) ? current : 0;
    set('stock_quantity', String(Math.max(0, base + delta)));
  }

  function selectCategoryCard(catName: string) {
    setIsCustomCategory(false);
    set('category', catName);
    setError('');
  }

  function validateStep1(): boolean {
    if (!form.name.trim()) {
      reportError('Please enter a name for your craft first.');
      return false;
    }
    const effectiveCategory = isCustomCategory ? customCategory.trim() : form.category.trim();
    if (!effectiveCategory || effectiveCategory === '__other__') {
      reportError('Please tap a category that fits your craft.');
      return false;
    }
    setError('');
    return true;
  }

  function validateStep2(): boolean {
    const priceVal = Number(form.price);
    if (form.price.trim() === '' || !Number.isFinite(priceVal) || priceVal < 0) {
      reportError('Please enter a valid price in Philippine Pesos (₱).');
      return false;
    }
    const stockVal = Number(form.stock_quantity);
    if (form.stock_quantity.trim() === '' || !Number.isFinite(stockVal) || stockVal < 0) {
      reportError('Please enter how many pieces are ready to sell.');
      return false;
    }
    if (hasVariations) {
      const validEntries = variations.filter(
        (v) => v.name?.trim() && (v.typeLabel || '').trim()
      );
      if (validEntries.length === 0) {
        reportError('Please add at least one choice (like Small or Red), or pick "One standard design".');
        return false;
      }
      if (variations.some((v) => !v.name?.trim() || !(v.typeLabel || '').trim())) {
        reportError('Please fill in the option type and choice name for each row, or remove unused rows.');
        return false;
      }
    }
    setError('');
    return true;
  }

  function goToStep(target: 1 | 2 | 3) {
    if (target === step) return;
    if (target > 1 && !validateStep1()) {
      setStep(1);
      return;
    }
    if (target > 2 && !validateStep2()) {
      setStep(2);
      return;
    }
    setError('');
    setStep(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function uploadProductPhoto(
    targetProductId: number,
    file: File,
    kind: 'main' | 'gallery' | 'variation',
    variationIndex?: number,
    imageFit?: Variation['image_fit']
  ): Promise<string> {
    const compressedFile = await compressImage(file, 1200, 1200, 0.8);
    if (compressedFile.size > MAX_UPLOAD_BYTES) {
      throw new Error(`${file.name} is still larger than 8 MB after compression.`);
    }

    const formData = new FormData();
    formData.append('productId', String(targetProductId));
    formData.append('kind', kind);
    if (kind === 'variation' && variationIndex != null) {
      formData.append('variationIndex', String(variationIndex));
      formData.append('variationFit', imageFit ?? 'cover');
    }
    formData.append('file', compressedFile);
    const response = await fetch(`/api/artisan/products/${targetProductId}/media`, {
      method: 'POST',
      body: formData,
    });
    const data = (await response.json()) as {
      status?: string;
      message?: string;
      url?: string;
    };
    if (!response.ok || data.status !== 'success') {
      throw new Error(data.message || `Could not upload ${file.name}.`);
    }
    if (!data.url) {
      throw new Error(`The photo ${file.name} uploaded but its address could not be confirmed.`);
    }
    return data.url;
  }

  async function uploadVariationPhotos(targetProductId: number, formIndexes: number[]) {
    for (const [variationIndex, formIndex] of formIndexes.entries()) {
      const photo = variationPhotoFiles[formIndex];
      if (!photo) continue;

      const imagePath = await uploadProductPhoto(
        targetProductId,
        photo,
        'variation',
        variationIndex,
        variations[formIndex]?.image_fit
      );
      setVariations((current) =>
        current.map((variation, index) =>
          index === formIndex ? { ...variation, image_path: imagePath } : variation
        )
      );
      setVariationPhotoFiles((current) =>
        current.map((file, index) => (index === formIndex ? null : file))
      );
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;

    if (!validateStep1()) {
      if (mode === 'create') setStep(1);
      return;
    }
    if (!validateStep2()) {
      if (mode === 'create') setStep(2);
      return;
    }

    setBusy(true);
    setError('');
    setSaved(false);

    const validVariationEntries = hasVariations
      ? variations
          .map((variation, index) => ({ variation, index }))
          .filter(({ variation }) => variation.name?.trim() && (variation.typeLabel || '').trim())
      : [];
    const validVariations = hasVariations
      ? validVariationEntries.map(({ variation }) => variation)
      : null;

    const effectiveCategory = isCustomCategory ? customCategory.trim() : form.category;

    const { ...creationFields } = form;
    const payload: Record<string, unknown> = {
      ...creationFields,
      category: effectiveCategory,
      price: Number(form.price) || 0,
      stock_quantity: Number(form.stock_quantity) || 0,
      has_variations: hasVariations,
      variations_data: validVariations,
      materials_used: form.materials_used ? form.materials_used.trim() : null,
    };

    try {
      if (mode === 'create') {
        let savedProductId = createdProductId;
        if (savedProductId == null) {
          const res = await fetch('/api/artisan/products', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          const data = await res.json();
          if (!res.ok || data.status !== 'success') {
            throw new Error(
              data.message || 'Could not save your creation. Please check the details and try again.'
            );
          }
          savedProductId = Number(data.id);
          if (!Number.isSafeInteger(savedProductId) || savedProductId <= 0) {
            throw new Error(
              'Your product was saved, but its ID could not be confirmed. Refresh your products page before trying again.'
            );
          }
          setCreatedProductId(savedProductId);
        } else {
          const res = await fetch(`/api/artisan/products/${savedProductId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          const data = await res.json();
          if (!res.ok || data.status !== 'success') {
            throw new Error(data.message || 'Could not save your product changes.');
          }
        }

        let photosToUpload = [...galleryPhotos];
        if (!hasUploadedCover && photosToUpload.length > 0) {
          await uploadProductPhoto(savedProductId, photosToUpload[0], 'main');
          setHasUploadedCover(true);
          photosToUpload = photosToUpload.slice(1);
          setGalleryPhotos(photosToUpload);
        }
        for (const photo of photosToUpload) {
          await uploadProductPhoto(savedProductId, photo, 'gallery');
          setGalleryPhotos((current) => current.filter((item) => item !== photo));
        }
        await uploadVariationPhotos(
          savedProductId,
          validVariationEntries.map(({ index }) => index)
        );
        window.location.assign('/artisan/products');
      } else {
        if (productId == null) {
          throw new Error('The product ID is missing. Refresh the page and try again.');
        }
        const res = await fetch(`/api/artisan/products/${productId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok || data.status !== 'success') {
          throw new Error(data.message || 'Could not save your changes. Please try again.');
        }
        await uploadVariationPhotos(
          productId,
          validVariationEntries.map(({ index }) => index)
        );
        window.location.assign('/artisan/products');
      }
    } catch (err: unknown) {
      reportError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const activeCategoryDisplay = isCustomCategory
    ? customCategory.trim() || 'Other'
    : form.category || 'Not selected';
  const selectedMaterials = parseMaterialList(form.materials_used);
  const showStep1 = mode === 'edit' || step === 1;
  const showStep2 = mode === 'edit' || step === 2;
  const showStep3 = mode === 'create' && step === 3;

  const stepsMeta = [
    { num: 1 as const, label: t('Name & Story'), Icon: Package },
    { num: 2 as const, label: t('Price & Choices'), Icon: Layers },
    { num: 3 as const, label: t('Photos & Save'), Icon: Camera },
  ];

  return (
    <form
      onSubmit={submit}
      onChangeCapture={() => {
        setSaved(false);
      }}
      aria-busy={busy}
      className="mt-6 space-y-5"
    >
      {busy && (
        <LogoLoadingOverlay
          message={mode === 'create' ? t('Saving craft and photos…') : t('Saving craft…')}
        />
      )}

      {/* Stepper Bar (Create Mode) */}
      {mode === 'create' && (
        <nav aria-label="Steps to add your craft" className="grid grid-cols-3 gap-2 sm:gap-3">
          {stepsMeta.map(({ num, label, Icon }) => {
            const active = step === num;
            const completed = step > num;
            return (
              <button
                key={num}
                type="button"
                onClick={() => goToStep(num)}
                aria-current={active ? 'step' : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl border px-2 py-2.5 text-center transition sm:flex-row sm:gap-2.5 sm:px-4 sm:text-left ${
                  active
                    ? 'border-crimson-600 bg-white ring-2 ring-crimson-500/20 shadow-xs'
                    : completed
                      ? 'border-ochre-300 bg-ochre-50/80 text-ochre-950 hover:border-ochre-500'
                      : 'border-abaca-200 bg-white/80 text-charcoal-600 hover:border-ochre-300'
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    active
                      ? 'bg-crimson-700 text-white'
                      : completed
                        ? 'bg-ochre-600 text-white'
                        : 'bg-canvas text-charcoal-700 border border-abaca-300'
                  }`}
                >
                  {completed ? <Check size={14} aria-hidden="true" /> : num}
                </span>
                <span className="min-w-0">
                  <span
                    className={`block truncate text-xs font-bold sm:text-sm ${
                      active ? 'text-crimson-800' : 'text-charcoal-800'
                    }`}
                  >
                    {label}
                  </span>
                </span>
                <Icon
                  size={15}
                  className={`hidden shrink-0 sm:block ${
                    active ? 'text-crimson-700' : 'text-ochre-700'
                  }`}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </nav>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-crimson-200 bg-crimson-50 px-4 py-3.5 text-sm text-crimson-900"
        >
          <AlertCircle size={19} className="mt-0.5 shrink-0 text-crimson-700" aria-hidden="true" />
          <div>
            <p className="font-bold">
              {mode === 'create' && createdProductId
                ? 'Craft created; photo uploads need attention'
                : 'Please check one item'}
            </p>
            <p className="mt-0.5 leading-5">{error}</p>
          </div>
        </div>
      )}

      {saved && (
        <p
          role="status"
          className="rounded-xl border border-ochre-300 bg-ochre-50 px-4 py-3 text-sm font-semibold text-ochre-950"
        >
          {mode === 'create' ? 'Craft details and photos saved.' : 'Craft details saved.'}
        </p>
      )}

      {/* STEP 1: ABOUT YOUR CRAFT */}
      {showStep1 && (
        <section className="overflow-hidden rounded-2xl border border-abaca-200 bg-white shadow-xs">
          <div className="flex items-start gap-3 border-b border-abaca-100 bg-canvas/80 px-4 py-4 sm:px-6">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ochre-100 font-serif text-sm font-bold text-ochre-900">
              1
            </span>
            <div>
              <h2 className="font-serif text-lg font-bold text-charcoal-900">
                {mode === 'create' ? t('Step 1 of 3 · About your craft') : t('Name & Story')}
              </h2>
              <p className="mt-0.5 text-xs leading-5 text-charcoal-600">
                {t('Tell buyers what you made and the materials you used.')}
              </p>
            </div>
          </div>

          <div className="space-y-6 p-4 sm:p-6">
            {/* Name */}
            <div>
              <label htmlFor="product-name" className="mb-1.5 block text-sm font-bold text-charcoal-900">
                {t('Name of your craft')} <span className="text-crimson-700">*</span>
              </label>
              <input
                id="product-name"
                className="input min-h-12 text-base"
                value={form.name}
                onChange={(e) => {
                  set('name', e.target.value);
                  if (error) setError('');
                }}
                placeholder={t('For example: Handwoven abaca basket')}
                required
              />
              <p className="mt-1.5 text-xs text-charcoal-500">
                {t('Use a clear name so buyers can easily find and recognize your work.')}
              </p>
            </div>

            {/* Visual Category Picker */}
            <div>
              <p className="mb-1 text-sm font-bold text-charcoal-900">
                {t('What kind of craft is this?')} <span className="text-crimson-700">*</span>
              </p>
              <p className="mb-3 text-xs text-charcoal-500">
                {t('Tap the closest category for your work.')}
              </p>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {categories.map((c) => {
                  const selected = !isCustomCategory && form.category === c.name;
                  const Icon = getCategoryIcon(c.name);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => selectCategoryCard(c.name)}
                      aria-pressed={selected}
                      className={`flex min-h-12 items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition sm:text-sm ${
                        selected
                          ? 'border-crimson-600 bg-crimson-50 text-crimson-900 ring-1 ring-crimson-500/20'
                          : 'border-abaca-200 bg-canvas/50 text-charcoal-800 hover:border-ochre-400 hover:bg-ochre-50/60'
                      }`}
                    >
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                          selected
                            ? 'bg-crimson-700 text-white'
                            : 'bg-white text-ochre-800 border border-abaca-200'
                        }`}
                      >
                        <Icon size={16} aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1 leading-tight">{c.name}</span>
                    </button>
                  );
                })}

                {legacyCat && (
                  <button
                    type="button"
                    onClick={() => selectCategoryCard(legacyCat)}
                    aria-pressed={!isCustomCategory && form.category === legacyCat}
                    className={`flex min-h-12 items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition ${
                      !isCustomCategory && form.category === legacyCat
                        ? 'border-crimson-600 bg-crimson-50 text-crimson-900'
                        : 'border-abaca-200 bg-canvas/50 text-charcoal-800 hover:border-ochre-400'
                    }`}
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-abaca-200 bg-white text-ochre-800">
                      <ScrollText size={16} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1 leading-tight">{legacyCat}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setIsCustomCategory(true);
                    set('category', '__other__');
                    setError('');
                  }}
                  aria-pressed={isCustomCategory}
                  className={`flex min-h-12 items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition sm:text-sm ${
                    isCustomCategory
                      ? 'border-crimson-600 bg-crimson-50 text-crimson-900 ring-1 ring-crimson-500/20'
                      : 'border-dashed border-abaca-300 bg-white text-charcoal-700 hover:border-ochre-400 hover:bg-ochre-50/40'
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                      isCustomCategory
                        ? 'bg-crimson-700 text-white'
                        : 'bg-canvas text-ochre-800 border border-abaca-200'
                    }`}
                  >
                    <Plus size={16} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1 leading-tight">{t('Other category')}</span>
                </button>
              </div>

              {isCustomCategory && (
                <div className="mt-3 rounded-xl border border-ochre-300 bg-ochre-50/50 p-3">
                  <input
                    type="text"
                    className="input min-h-11 text-sm"
                    aria-label={t('Type the category name')}
                    placeholder={t('Type the category name')}
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value)}
                    required
                  />
                </div>
              )}
            </div>

            {/* Materials Used with Tap Chips */}
            <div>
              <label htmlFor="product-materials" className="mb-1 block text-sm font-bold text-charcoal-900">
                {t('Materials used')} <span className="font-normal text-charcoal-500">(optional)</span>
              </label>
              <p className="mb-2.5 text-xs text-charcoal-500">
                {t('Tap common materials to add them, or type your own.')}
              </p>

              <div className="mb-2.5 flex flex-wrap gap-2">
                {QUICK_MATERIALS.map((mat) => {
                  const active = selectedMaterials.some(
                    (item) => item.toLowerCase() === mat.toLowerCase()
                  );
                  return (
                    <button
                      key={mat}
                      type="button"
                      onClick={() => toggleMaterialChip(mat)}
                      aria-pressed={active}
                      className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition ${
                        active
                          ? 'border-ochre-600 bg-ochre-100 text-ochre-950'
                          : 'border-abaca-200 bg-canvas text-charcoal-700 hover:border-ochre-400 hover:bg-ochre-50'
                      }`}
                    >
                      {active ? (
                        <Check size={13} className="text-crimson-700" aria-hidden="true" />
                      ) : (
                        <Plus size={13} className="text-ochre-700" aria-hidden="true" />
                      )}
                      {mat}
                    </button>
                  );
                })}
              </div>

              <input
                id="product-materials"
                className="input min-h-11"
                value={form.materials_used}
                onChange={(e) => set('materials_used', e.target.value)}
                placeholder={t('For example: Abaca fiber, bamboo, natural dyes')}
              />
            </div>

            {/* Story / Description */}
            <div>
              <label
                htmlFor="product-description"
                className="mb-1.5 block text-sm font-bold text-charcoal-900"
              >
                {t('Tell buyers about your craft')}
              </label>
              <textarea
                id="product-description"
                className="input min-h-28 resize-y leading-6"
                value={form.description}
                onChange={(e) => set('description', e.target.value)}
                placeholder={t(
                  'Describe how it is made, how it can be used, and what makes it special.'
                )}
              />
              <p className="mt-2 flex items-start gap-2 rounded-xl border border-ochre-200 bg-ochre-50/60 px-3 py-2.5 text-xs leading-5 text-charcoal-700">
                <CircleHelp size={15} className="mt-0.5 shrink-0 text-ochre-800" aria-hidden="true" />
                <span>
                  {t(
                    'Share only cultural knowledge and pattern meanings that you and your community are comfortable sharing publicly.'
                  )}
                </span>
              </p>
            </div>

            {mode === 'create' && (
              <div className="flex justify-end border-t border-abaca-100 pt-4">
                <button
                  type="button"
                  onClick={() => goToStep(2)}
                  className="btn-primary min-h-12 w-full !rounded-xl px-6 text-sm sm:w-auto"
                >
                  {t('Next: Price & Choices')}
                  <ArrowRight size={17} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* STEP 2: PRICE, READY PIECES & OPTIONAL CHOICES */}
      {showStep2 && (
        <section className="overflow-hidden rounded-2xl border border-abaca-200 bg-white shadow-xs">
          <div className="flex items-start gap-3 border-b border-abaca-100 bg-canvas/80 px-4 py-4 sm:px-6">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ochre-100 font-serif text-sm font-bold text-ochre-900">
              2
            </span>
            <div>
              <h2 className="font-serif text-lg font-bold text-charcoal-900">
                {mode === 'create' ? t('Step 2 of 3 · Price, stock & choices') : t('Price & Choices')}
              </h2>
              <p className="mt-0.5 text-xs leading-5 text-charcoal-600">
                {t('Set your price, how many pieces are ready, and any sizes or colors.')}
              </p>
            </div>
          </div>

          <div className="space-y-6 p-4 sm:p-6">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              {/* Price */}
              <div className="rounded-2xl border border-abaca-200 bg-canvas/50 p-4">
                <label htmlFor="product-price" className="mb-1.5 block text-sm font-bold text-charcoal-900">
                  {t('Price for 1 piece')} <span className="text-crimson-700">*</span>
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-3.5 z-10 flex items-center text-base font-bold text-crimson-700">
                    ₱
                  </span>
                  <input
                    id="product-price"
                    className="input min-h-12 w-full !pl-9 text-lg font-bold tabular-nums"
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    value={form.price}
                    onChange={(e) => {
                      set('price', e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="0.00"
                    required
                  />
                </div>
                <p className="mt-2 text-xs text-charcoal-500">
                  {t('Enter the price in Philippine Pesos (₱).')}
                </p>
              </div>

              {/* Stock with Big Stepper */}
              <div className="rounded-2xl border border-abaca-200 bg-canvas/50 p-4">
                <label htmlFor="product-stock" className="mb-1.5 block text-sm font-bold text-charcoal-900">
                  {t('How many pieces are ready to sell?')} <span className="text-crimson-700">*</span>
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => adjustStock(-1)}
                    aria-label="Decrease pieces ready"
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-abaca-300 bg-white text-charcoal-800 transition hover:bg-ochre-50"
                  >
                    <Minus size={18} aria-hidden="true" />
                  </button>
                  <input
                    id="product-stock"
                    className="input min-h-12 text-center text-lg font-bold tabular-nums"
                    type="number"
                    min="0"
                    step="1"
                    inputMode="numeric"
                    value={form.stock_quantity}
                    onChange={(e) => {
                      set('stock_quantity', e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="1"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => adjustStock(1)}
                    aria-label="Increase pieces ready"
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-abaca-300 bg-white text-charcoal-800 transition hover:bg-ochre-50"
                  >
                    <Plus size={18} aria-hidden="true" />
                  </button>
                </div>
                <p className="mt-2 text-xs text-charcoal-500">
                  {t('Tap + or - to adjust, or type the number.')}
                </p>
              </div>
            </div>

            {/* Options / Variations */}
            <div className="space-y-4 border-t border-abaca-100 pt-5">
              <p className="text-sm font-bold text-charcoal-900">
                {t('Does this craft come in different choices?')}
              </p>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setHasVariations(false)}
                  aria-pressed={!hasVariations}
                  className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition ${
                    !hasVariations
                      ? 'border-crimson-600 bg-crimson-50/70 ring-1 ring-crimson-500/20'
                      : 'border-abaca-200 bg-white hover:border-ochre-400'
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                      !hasVariations
                        ? 'border-crimson-700 bg-crimson-700 text-white'
                        : 'border-abaca-300 bg-white'
                    }`}
                  >
                    {!hasVariations && <Check size={12} aria-hidden="true" />}
                  </span>
                  <span>
                    <span className="block text-sm font-bold text-charcoal-900">
                      {t('One standard design')}
                    </span>
                    <span className="mt-0.5 block text-xs text-charcoal-600">
                      {t('Same price and style for every piece')}
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setHasVariations(true);
                    if (variations.length === 0) {
                      setVariations([{ name: '', stock: 5, price: 0, type: 'size', typeLabel: 'Size' }]);
                      setVariationPhotoFiles([null]);
                    }
                  }}
                  aria-pressed={hasVariations}
                  className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition ${
                    hasVariations
                      ? 'border-crimson-600 bg-crimson-50/70 ring-1 ring-crimson-500/20'
                      : 'border-abaca-200 bg-white hover:border-ochre-400'
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                      hasVariations
                        ? 'border-crimson-700 bg-crimson-700 text-white'
                        : 'border-abaca-300 bg-white'
                    }`}
                  >
                    {hasVariations && <Check size={12} aria-hidden="true" />}
                  </span>
                  <span>
                    <span className="block text-sm font-bold text-charcoal-900">
                      {t('Has sizes, colors, or patterns')}
                    </span>
                    <span className="mt-0.5 block text-xs text-charcoal-600">
                      {t('Buyers can choose before adding to basket')}
                    </span>
                  </span>
                </button>
              </div>

              {hasVariations && (
                <div className="space-y-3 pt-1">
                  {variations.map((v, idx) => {
                    const standardTypes = ['size', 'color', 'material', 'pattern', 'others'];
                    const isStandard = standardTypes.includes(v.type);
                    const isCustom = !isStandard || v.type === 'custom';
                    const customTypesInUse = Array.from(
                      new Map(
                        variations
                          .filter((x) => !standardTypes.includes(x.type) && x.typeLabel?.trim())
                          .map((x) => [
                            x.typeLabel.toLowerCase(),
                            { type: x.type, typeLabel: x.typeLabel },
                          ])
                      ).values()
                    );
                    const photoOpen =
                      openVariationPhotos[idx] ||
                      Boolean(variationPhotoFiles[idx]) ||
                      Boolean(v.image_path);

                    return (
                      <div
                        key={idx}
                        className="space-y-3 rounded-2xl border border-abaca-200 bg-canvas/60 p-3.5 sm:p-4"
                      >
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                          <div className={isCustom ? 'sm:col-span-3' : 'sm:col-span-4'}>
                            <label
                              htmlFor={`variation-type-${idx}`}
                              className="block text-xs font-bold text-charcoal-800"
                            >
                              {t('Option type')}
                            </label>
                            <select
                              id={`variation-type-${idx}`}
                              className="input mt-1 min-h-11 w-full bg-white text-sm"
                              value={
                                isStandard
                                  ? v.type
                                  : customTypesInUse.some((ct) => ct.type === v.type)
                                    ? v.type
                                    : 'custom'
                              }
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val === 'custom') {
                                  setVariations((vs) =>
                                    vs.map((x, i) =>
                                      i === idx ? { ...x, type: 'custom', typeLabel: '' } : x
                                    )
                                  );
                                } else {
                                  const std = STANDARD_VARIATION_TYPES.find((x) => x.type === val);
                                  if (std) {
                                    setVariations((vs) =>
                                      vs.map((x, i) =>
                                        i === idx
                                          ? { ...x, type: std.type, typeLabel: std.typeLabel }
                                          : x
                                      )
                                    );
                                  } else {
                                    const cst = customTypesInUse.find((x) => x.type === val);
                                    if (cst) {
                                      setVariations((vs) =>
                                        vs.map((x, i) =>
                                          i === idx
                                            ? { ...x, type: cst.type, typeLabel: cst.typeLabel }
                                            : x
                                        )
                                      );
                                    }
                                  }
                                }
                              }}
                            >
                              {STANDARD_VARIATION_TYPES.map((st) => (
                                <option key={st.type} value={st.type}>
                                  {st.typeLabel}
                                </option>
                              ))}
                              {customTypesInUse.map((ct) => (
                                <option key={ct.type} value={ct.type}>
                                  {ct.typeLabel}
                                </option>
                              ))}
                              <option value="custom">Custom type…</option>
                            </select>
                          </div>

                          {isCustom && (
                            <div className="sm:col-span-3">
                              <label
                                htmlFor={`variation-custom-type-${idx}`}
                                className="block text-xs font-bold text-crimson-800"
                              >
                                Custom name <span className="text-crimson-700">*</span>
                              </label>
                              <input
                                id={`variation-custom-type-${idx}`}
                                className="input mt-1 min-h-11 w-full text-sm"
                                placeholder="e.g. Wood finish"
                                value={v.typeLabel}
                                onChange={(e) => {
                                  const label = e.target.value;
                                  const slug =
                                    'custom_' + label.toLowerCase().replace(/[^a-z0-9]+/g, '_');
                                  setVariations((vs) =>
                                    vs.map((x, i) =>
                                      i === idx
                                        ? { ...x, type: slug || 'custom', typeLabel: label }
                                        : x
                                    )
                                  );
                                }}
                              />
                            </div>
                          )}

                          <div className={isCustom ? 'sm:col-span-3' : 'sm:col-span-4'}>
                            <label
                              htmlFor={`variation-value-${idx}`}
                              className="block text-xs font-bold text-charcoal-800"
                            >
                              {t('Choice name')} <span className="text-crimson-700">*</span>
                            </label>
                            <input
                              id={`variation-value-${idx}`}
                              className="input mt-1 min-h-11 w-full bg-white text-sm"
                              placeholder={isCustom ? 'e.g. Mahogany' : 'e.g. Small or Red'}
                              value={v.name}
                              onChange={(e) =>
                                setVariations((vs) =>
                                  vs.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x))
                                )
                              }
                            />
                          </div>

                          <div className={isCustom ? 'sm:col-span-1' : 'sm:col-span-2'}>
                            <label
                              htmlFor={`variation-stock-${idx}`}
                              className="block text-xs font-bold text-charcoal-800"
                            >
                              {t('Pieces ready')}
                            </label>
                            <input
                              id={`variation-stock-${idx}`}
                              className="input mt-1 min-h-11 w-full bg-white text-sm"
                              type="number"
                              min={0}
                              inputMode="numeric"
                              value={v.stock}
                              onChange={(e) =>
                                setVariations((vs) =>
                                  vs.map((x, i) =>
                                    i === idx
                                      ? { ...x, stock: Math.max(0, Number(e.target.value)) }
                                      : x
                                  )
                                )
                              }
                            />
                          </div>

                          <div className="sm:col-span-2">
                            <label
                              htmlFor={`variation-price-${idx}`}
                              className="block text-xs font-bold text-charcoal-800"
                            >
                              {t('Extra price (₱)')}
                            </label>
                            <input
                              id={`variation-price-${idx}`}
                              className="input mt-1 min-h-11 w-full bg-white text-sm"
                              type="number"
                              min={0}
                              step="0.01"
                              inputMode="decimal"
                              value={v.price}
                              onChange={(e) =>
                                setVariations((vs) =>
                                  vs.map((x, i) =>
                                    i === idx
                                      ? { ...x, price: Math.max(0, Number(e.target.value)) }
                                      : x
                                  )
                                )
                              }
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-abaca-200/70 pt-2.5">
                          <button
                            type="button"
                            onClick={() =>
                              setOpenVariationPhotos((prev) => ({ ...prev, [idx]: !photoOpen }))
                            }
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-ochre-900 transition hover:bg-ochre-100"
                          >
                            <Camera size={14} aria-hidden="true" />
                            {t('Photo for this choice')}
                          </button>

                          <button
                            type="button"
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-crimson-700 transition hover:bg-crimson-50"
                            aria-label={`Remove ${v.typeLabel || 'option'} ${v.name || ''}`}
                            onClick={() => {
                              setVariations((vs) => vs.filter((_, i) => i !== idx));
                              setVariationPhotoFiles((files) => files.filter((_, i) => i !== idx));
                            }}
                          >
                            <Trash2 size={14} aria-hidden="true" /> {t('Remove')}
                          </button>
                        </div>

                        {photoOpen && (
                          <div className="pt-1">
                            <ProductPhotoEditor
                              inputId={`variation-photo-${idx}`}
                              label={`${v.typeLabel || 'Option'} ${v.name || idx + 1}`}
                              file={variationPhotoFiles[idx] ?? null}
                              imageUrl={v.image_path}
                              fit={v.image_fit ?? 'cover'}
                              disabled={busy}
                              onCropped={(file, fit) => {
                                setVariationPhotoFiles((current) =>
                                  current.map((item, index) => (index === idx ? file : item))
                                );
                                setVariations((current) =>
                                  current.map((variation, index) =>
                                    index === idx ? { ...variation, image_fit: fit } : variation
                                  )
                                );
                              }}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}

                  <button
                    type="button"
                    className="btn-outline min-h-11 text-sm"
                    onClick={() => {
                      const last = variations[variations.length - 1];
                      setVariations((vs) => [
                        ...vs,
                        last
                          ? {
                              name: '',
                              stock: 5,
                              price: 0,
                              type: last.type,
                              typeLabel: last.typeLabel,
                            }
                          : { name: '', stock: 5, price: 0, type: 'size', typeLabel: 'Size' },
                      ]);
                      setVariationPhotoFiles((files) => [...files, null]);
                    }}
                  >
                    <Plus size={16} aria-hidden="true" /> {t('Add another choice')}
                  </button>
                </div>
              )}
            </div>

            {mode === 'create' && (
              <div className="flex flex-col-reverse gap-3 border-t border-abaca-100 pt-4 sm:flex-row sm:justify-between">
                <button
                  type="button"
                  onClick={() => goToStep(1)}
                  className="btn-outline min-h-12 w-full !rounded-xl px-5 text-sm sm:w-auto"
                >
                  <ArrowLeft size={16} aria-hidden="true" />
                  {t('Back')}
                </button>
                <button
                  type="button"
                  onClick={() => goToStep(3)}
                  className="btn-primary min-h-12 w-full !rounded-xl px-6 text-sm sm:w-auto"
                >
                  {t('Next: Add Photos')}
                  <ArrowRight size={17} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* STEP 3: PHOTOS & FINAL SUMMARY (CREATE MODE) */}
      {showStep3 && (
        <section className="overflow-hidden rounded-2xl border border-abaca-200 bg-white shadow-xs">
          <div className="flex items-start gap-3 border-b border-abaca-100 bg-canvas/80 px-4 py-4 sm:px-6">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ochre-100 text-ochre-900">
              <Camera size={18} aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-serif text-lg font-bold text-charcoal-900">
                {t('Step 3 of 3 · Photos & final check')}
              </h2>
              <p className="mt-0.5 text-xs leading-5 text-charcoal-600">
                {t('Clear photos help buyers appreciate the details of your handmade work.')}
              </p>
            </div>
          </div>

          <div className="space-y-6 p-4 sm:p-6">
            {/* Friendly Big Upload Dropzone */}
            <div>
              <label
                htmlFor="new-product-photos"
                className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-ochre-400 bg-ochre-50/40 px-5 py-8 text-center transition hover:border-crimson-600 hover:bg-ochre-50/80"
              >
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-crimson-700 shadow-xs border border-ochre-200">
                  <Camera size={26} aria-hidden="true" />
                </span>
                <span className="mt-3 text-base font-bold text-charcoal-900">
                  {t('Tap here to choose photos')}
                </span>
                <span className="mt-1 max-w-md text-xs leading-relaxed text-charcoal-600">
                  {t(
                    'Take clear photos in bright natural light. The first photo becomes your main cover photo.'
                  )}
                </span>
                <input
                  id="new-product-photos"
                  className="sr-only"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={busy}
                  onChange={(event) => {
                    const files = Array.from(event.currentTarget.files ?? []);
                    event.currentTarget.value = '';
                    if (!files.length) return;
                    if (files.some((file) => !ACCEPTED_IMAGE_TYPES.includes(file.type))) {
                      setError('Choose only JPEG, PNG, or WebP craft photos.');
                      return;
                    }
                    setError('');
                    setSaved(false);
                    setGalleryPhotos((current) => [...current, ...files]);
                  }}
                />
              </label>
            </div>

            {galleryPhotos.length > 0 && (
              <ul className="space-y-4">
                {galleryPhotos.map((photo, index) => (
                  <li
                    key={`${photo.name}-${photo.lastModified}-${index}`}
                    className="rounded-2xl border border-abaca-200 bg-canvas/50 p-3.5 sm:p-4"
                  >
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            index === 0
                              ? 'bg-crimson-700 text-white'
                              : 'border border-abaca-200 bg-white text-charcoal-700'
                          }`}
                        >
                          {index === 0 && <Star size={11} aria-hidden="true" />}
                          {index === 0 ? t('Cover photo') : `${t('Gallery photo')} ${index + 1}`}
                        </span>
                        <p className="truncate text-xs text-charcoal-500">{photo.name}</p>
                      </div>

                      <div className="flex items-center gap-2">
                        {index > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setGalleryPhotos((current) => {
                                const next = [...current];
                                const [picked] = next.splice(index, 1);
                                return [picked, ...next];
                              });
                            }}
                            className="rounded-lg border border-ochre-300 bg-ochre-50 px-2.5 py-1 text-xs font-semibold text-ochre-900 transition hover:bg-ochre-100"
                          >
                            {t('Make cover')}
                          </button>
                        )}
                        <button
                          type="button"
                          className="rounded-lg px-2.5 py-1 text-xs font-semibold text-crimson-700 transition hover:bg-crimson-50"
                          disabled={busy}
                          onClick={() => {
                            setSaved(false);
                            setGalleryPhotos((current) =>
                              current.filter((_, photoIndex) => photoIndex !== index)
                            );
                          }}
                        >
                          {t('Remove')}
                        </button>
                      </div>
                    </div>

                    <ProductPhotoEditor
                      inputId={`product-photo-${index}`}
                      label={index === 0 ? 'cover' : `gallery ${index + 1}`}
                      file={photo}
                      fit="cover"
                      fullPhotoMode="canvas"
                      disabled={busy}
                      onCropped={(updatedPhoto) => {
                        if (!updatedPhoto) return;
                        setSaved(false);
                        setGalleryPhotos((current) =>
                          current.map((item, photoIndex) =>
                            photoIndex === index ? updatedPhoto : item
                          )
                        );
                      }}
                    />
                  </li>
                ))}
              </ul>
            )}

            {/* Reassuring Quick Summary */}
            <div className="rounded-2xl border border-abaca-200 bg-canvas p-4 sm:p-5">
              <h3 className="font-serif text-base font-bold text-charcoal-900">
                {t('Quick summary before saving')}
              </h3>
              <dl className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                <div>
                  <dt className="text-charcoal-500">{t('Craft name')}</dt>
                  <dd className="mt-0.5 font-bold text-charcoal-900">{form.name || '—'}</dd>
                </div>
                <div>
                  <dt className="text-charcoal-500">{t('Category')}</dt>
                  <dd className="mt-0.5 font-bold text-charcoal-900">{activeCategoryDisplay}</dd>
                </div>
                <div>
                  <dt className="text-charcoal-500">{t('Price')}</dt>
                  <dd className="mt-0.5 font-bold text-crimson-700">
                    ₱{Number(form.price || 0).toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                  </dd>
                </div>
                <div>
                  <dt className="text-charcoal-500">{t('Pieces ready to sell')}</dt>
                  <dd className="mt-0.5 font-bold text-charcoal-900">{form.stock_quantity || '0'}</dd>
                </div>
                <div>
                  <dt className="text-charcoal-500">{t('Choices added')}</dt>
                  <dd className="mt-0.5 font-bold text-charcoal-900">
                    {hasVariations ? variations.filter((v) => v.name.trim()).length : 'None'}
                  </dd>
                </div>
                <div>
                  <dt className="text-charcoal-500">{t('Photos attached')}</dt>
                  <dd className="mt-0.5 font-bold text-charcoal-900">{galleryPhotos.length}</dd>
                </div>
              </dl>
              <p className="mt-3 border-t border-abaca-200 pt-2.5 text-xs text-charcoal-600">
                {t('You can add or change workshop details after saving.')}
              </p>
            </div>

            <div className="flex flex-col-reverse gap-3 border-t border-abaca-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={() => goToStep(2)}
                className="btn-outline min-h-12 w-full !rounded-xl px-5 text-sm sm:w-auto"
              >
                <ArrowLeft size={16} aria-hidden="true" />
                {t('Back')}
              </button>

              <button
                className="btn-primary min-h-12 w-full !rounded-xl px-6 text-sm sm:w-auto"
                disabled={busy}
                type="submit"
              >
                {busy ? (
                  <LoaderCircle size={17} className="animate-spin" aria-hidden="true" />
                ) : (
                  <Save size={17} aria-hidden="true" />
                )}
                {busy ? t('Saving craft and photos…') : t('Save & Publish Craft')}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Save Bar for Edit Mode */}
      {mode === 'edit' && (
        <div className="flex flex-col gap-3 rounded-2xl border border-abaca-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <p className="text-xs leading-5 text-charcoal-600">
            Your changes will appear on your marketplace listing.
          </p>
          <button
            className="btn-primary min-h-11 w-full !rounded-xl sm:w-auto"
            disabled={busy}
            type="submit"
          >
            {busy ? (
              <LoaderCircle size={17} className="animate-spin" aria-hidden="true" />
            ) : (
              <Save size={17} aria-hidden="true" />
            )}
            {busy ? t('Saving craft…') : t('Save changes')}
          </button>
        </div>
      )}
    </form>
  );
}
