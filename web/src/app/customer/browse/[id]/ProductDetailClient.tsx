'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Languages,
  MapPin,
  MessageCircle,
  Minus,
  PackageCheck,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import { useToast } from '@/components/Toast';
import type { Product, TutorialDate, Variation } from '@/lib/types';
import { normalizeTutorialLearningOutcomes } from '@/lib/tutorialLearningOutcomes';
import { useProductVariationImage } from './ProductVariationImageContext';
import ExperienceMap from './ExperienceMap';

type PurchaseView = 'product' | 'workshop' | 'message';
type PurchaseType = 'product' | 'workshop';

const peso = (amount: number) =>
  `₱${Number(amount || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function formatDuration(minutes?: number | null) {
  if (!minutes || minutes <= 0) return null;
  if (minutes < 60) return `${minutes} min`;
  const hrs = Math.floor(minutes / 60);
  const rem = minutes % 60;
  const hrLabel = `${hrs} ${hrs === 1 ? 'hr' : 'hrs'}`;
  return rem > 0 ? `${hrLabel} ${rem} min` : hrLabel;
}

function formatTime12h(value?: string | null) {
  if (!value) return '';
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return value;
  const h = Number(match[1]);
  const m = match[2];
  if (!Number.isInteger(h) || h < 0 || h > 23) return value;
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${m} ${period}`;
}

function formatSessionDate(value: string) {
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString('en-PH', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
}

function sessionVenue(date: TutorialDate, fallback?: string | null) {
  if (date.location?.trim()) return date.location;
  const parts = [
    date.venue_meeting_place,
    date.venue_street,
    date.venue_barangay,
    date.venue_municipality,
    date.venue_province,
  ].filter((part): part is string => Boolean(part?.trim()));
  return parts.join(', ') || fallback || 'Venue details will be shared by the artisan';
}

function parseListItems(value?: string | string[] | null): string[] {
  const raw = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(/\r?\n/)
      : [];
  return raw
    .map((entry) => entry.replace(/^[\s\-•*]+/, '').trim())
    .filter(Boolean);
}

function isMeaningfulNote(value?: string | null): value is string {
  if (!value) return false;
  const trimmed = value.trim().toLowerCase();
  return Boolean(trimmed) && !['none', 'n/a', 'na', 'no fee inclusion', 'nothing'].includes(trimmed);
}

function buildInitialVariants(grouped: Record<string, Variation[]>) {
  const initial: Record<string, Variation> = {};
  for (const [label, options] of Object.entries(grouped)) {
    const firstAvailable = options.find((opt) => (Number(opt.stock) || 0) > 0) ?? options[0];
    if (firstAvailable) initial[label] = firstAvailable;
  }
  return initial;
}

function QuantityStepper({
  value,
  max,
  label,
  onChange,
  disabled = false,
}: {
  value: number;
  max: number;
  label: string;
  onChange: (value: number) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-abaca-200 bg-canvas px-3 py-2.5">
      <span className="text-sm font-semibold text-charcoal-800">{label}</span>
      <div className="flex items-center overflow-hidden rounded-lg border border-abaca-300 bg-white">
        <button
          type="button"
          onClick={() => onChange(Math.max(1, value - 1))}
          disabled={disabled || value <= 1}
          aria-label={`Decrease ${label.toLowerCase()}`}
          className="flex h-10 w-10 items-center justify-center text-charcoal-700 transition hover:bg-ochre-50 disabled:opacity-40"
        >
          <Minus size={15} aria-hidden="true" />
        </button>
        <span className="min-w-10 text-center text-sm font-bold tabular-nums text-charcoal-900" aria-live="polite">
          {value}
        </span>
        <button
          type="button"
          onClick={() => onChange(Math.min(max, value + 1))}
          disabled={disabled || value >= max}
          aria-label={`Increase ${label.toLowerCase()}`}
          className="flex h-10 w-10 items-center justify-center text-charcoal-700 transition hover:bg-ochre-50 disabled:opacity-40"
        >
          <Plus size={15} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export default function ProductDetailClient({
  product,
  loggedIn,
  view,
  artisanPhone,
  buttonLabel,
}: {
  product: Product;
  loggedIn: boolean;
  view: PurchaseView;
  artisanPhone?: string | null;
  buttonLabel?: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const { setSelectedImage, setSelectedImageFit } = useProductVariationImage();

  const variations = useMemo(() => product.variations_data ?? [], [product.variations_data]);
  const grouped = useMemo(
    () =>
      variations.reduce<Record<string, Variation[]>>((groups, variation) => {
        (groups[variation.typeLabel] ??= []).push(variation);
        return groups;
      }, {}),
    [variations]
  );
  const hasVariations = Object.keys(grouped).length > 0;

  const [selectedVariants, setSelectedVariants] = useState<Record<string, Variation>>(() =>
    buildInitialVariants(grouped)
  );

  const tutorialDates = useMemo(() => product.tutorial_dates ?? [], [product.tutorial_dates]);
  const firstOpenSessionIndex = useMemo(
    () => tutorialDates.findIndex((d) => (d.available_slots ?? 1) > 0),
    [tutorialDates]
  );

  const [session, setSession] = useState<number | null>(() =>
    firstOpenSessionIndex >= 0 ? firstOpenSessionIndex : null
  );
  const [qty, setQty] = useState(1);
  const [attendeeFor, setAttendeeFor] = useState<'self' | 'others'>('self');
  const [attendeeName, setAttendeeName] = useState('');
  const [venueMap, setVenueMap] = useState<{
    name: string;
    lat: number | null;
    lng: number | null;
  } | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const selectedEntries = Object.values(selectedVariants);
  const currentVariantPrice =
    view === 'product'
      ? Object.entries(grouped).reduce((total, [label, options]) => {
          const selected = selectedVariants[label];
          if (selected) return total + (Number(selected.price) || 0);
          const lowestPrice = Math.min(...options.map((option) => Number(option.price) || 0));
          return total + (Number.isFinite(lowestPrice) ? lowestPrice : 0);
        }, 0)
      : 0;
  const productPrice = Number(product.price) + currentVariantPrice;
  const formattedVariant =
    view === 'product'
      ? Object.entries(selectedVariants)
          .map(([type, variant]) => `${type}: ${variant.name}`)
          .join(' · ')
      : '';

  const effectiveStock = useMemo(() => {
    if (!hasVariations || selectedEntries.length === 0) {
      return Math.max(0, Number(product.stock_quantity) || 0);
    }
    const variantMin = Math.min(...selectedEntries.map((v) => Math.max(0, Number(v.stock) || 0)));
    return Math.min(Math.max(0, Number(product.stock_quantity) || 0), variantMin);
  }, [hasVariations, product.stock_quantity, selectedEntries]);

  const tutorialDetails = product.tutorial_details;
  const selectedTutorialDate = session === null ? undefined : tutorialDates[session];
  const selectedSessionIsFull =
    session !== null && (tutorialDates[session]?.available_slots ?? 1) <= 0;
  const validWorkshopPrices = tutorialDates
    .map((date) => Number(date.price))
    .filter((price) => Number.isFinite(price) && price >= 0);
  const lowestWorkshopPrice = validWorkshopPrices.length ? Math.min(...validWorkshopPrices) : 0;
  const workshopPrice = Number(selectedTutorialDate?.price ?? lowestWorkshopPrice);
  const workshopIsFree = workshopPrice === 0;

  const tutorialLearnings = parseListItems(normalizeTutorialLearningOutcomes(product.tutorial_learnings));
  const participantReceives = parseListItems(tutorialDetails?.participants_receive);
  const workshopImage = product.tutorial_gallery?.find((image) => image.trim()) ?? product.image_path;
  const workshopVenue =
    session !== null && selectedTutorialDate
      ? sessionVenue(selectedTutorialDate, product.tutorial_location)
      : product.tutorial_location || 'Venue details will be shared by the artisan';
  const selectedVenueLat = selectedTutorialDate?.lat
    ? Number(selectedTutorialDate.lat)
    : product.tutorial_lat;
  const selectedVenueLng = selectedTutorialDate?.lng
    ? Number(selectedTutorialDate.lng)
    : product.tutorial_lng;

  const bringItems = useMemo(() => {
    const req = tutorialDetails?.materials_requirements?.trim() ?? '';
    const extra = product.tutorial_things_to_bring?.trim() ?? '';
    if (req && extra && req.toLowerCase() === extra.toLowerCase()) return [req];
    return [req, extra].filter(Boolean);
  }, [product.tutorial_things_to_bring, tutorialDetails?.materials_requirements]);

  const feeInclusion = isMeaningfulNote(tutorialDetails?.fee_inclusion)
    ? tutorialDetails?.fee_inclusion
    : null;
  const hasExtraWorkshopInfo =
    tutorialLearnings.length > 0 ||
    Boolean(tutorialDetails?.materials_provided) ||
    bringItems.length > 0 ||
    Boolean(feeInclusion) ||
    Boolean(tutorialDetails?.attendance_instructions?.trim()) ||
    Boolean(tutorialDetails?.additional_notes?.trim());

  useEffect(() => {
    if (!venueMap) return;

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setVenueMap(null);
    }

    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [venueMap]);

  useEffect(() => {
    if (view !== 'workshop') return;

    const hash = window.location.hash;
    if (!hash.startsWith('#session-')) return;
    const selectedIndex = Number.parseInt(hash.slice('#session-'.length), 10);
    if (
      Number.isInteger(selectedIndex) &&
      selectedIndex >= 0 &&
      selectedIndex < tutorialDates.length
    ) {
      setSession(selectedIndex);
    }
  }, [tutorialDates.length, view]);

  function selectVariation(typeLabel: string, option: Variation) {
    const next = { ...selectedVariants, [typeLabel]: option };
    setSelectedVariants(next);
    const nextEntries = Object.values(next);
    const nextStock = Math.min(
      Math.max(0, Number(product.stock_quantity) || 0),
      ...nextEntries.map((v) => Math.max(0, Number(v.stock) || 0))
    );
    setQty((prev) => Math.max(1, Math.min(prev, Math.max(1, nextStock))));

    const selectedImageVariant = option.image_path
      ? option
      : nextEntries.find((variant) => variant.image_path);
    setSelectedImage(selectedImageVariant?.image_path ?? null);
    setSelectedImageFit(selectedImageVariant?.image_fit ?? 'cover');
    setMsg('');
  }

  function handleQtyChange(nextQty: number) {
    const maxQty = Math.max(1, effectiveStock);
    setQty(Math.min(maxQty, Math.max(1, nextQty)));
  }

  function selectSession(index: number) {
    setSession(index);
    setMsg('');
  }

  async function addToCart(purchaseType: PurchaseType) {
    if (!loggedIn) {
      router.push(`/auth/login?next=/customer/browse/${product.id}`);
      return;
    }

    if (purchaseType === 'product' && hasVariations) {
      const missingGroup = Object.keys(grouped).find((label) => !selectedVariants[label]);
      if (missingGroup) {
        setMsg(`Please choose a ${missingGroup.toLowerCase()} option first.`);
        return;
      }
    }

    if (purchaseType === 'workshop' && session === null) {
      setMsg('Please choose a workshop session before continuing.');
      return;
    }

    const trimmedAttendee = attendeeName.trim();
    if (purchaseType === 'workshop' && attendeeFor === 'others' && !trimmedAttendee) {
      setMsg('Please enter the full name of the attendee.');
      return;
    }

    setBusy(true);
    setMsg('');

    try {
      const response = await fetch('/api/cart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_id: product.id,
          purchase_type: purchaseType,
          quantity: purchaseType === 'workshop' ? 1 : qty,
          selected_variant: purchaseType === 'product' ? formattedVariant || null : null,
          selected_session:
            purchaseType === 'workshop' && session !== null
              ? tutorialDates[session] ?? null
              : null,
          attendee_for: purchaseType === 'workshop' ? attendeeFor : 'self',
          attendee_name:
            purchaseType === 'workshop' && attendeeFor === 'others' ? trimmedAttendee : null,
        }),
      });
      const data = (await response.json()) as { status?: string; message?: string };
      if (!response.ok || data.status !== 'success') {
        throw new Error(data.message || 'Could not add this item to your basket.');
      }

      router.refresh();
      const label =
        purchaseType === 'workshop'
          ? 'Workshop added to your basket.'
          : qty > 1
            ? `${qty} crafts added to your basket.`
            : 'Craft added to your basket.';
      toast.success(label, { label: 'View basket', href: '/cart' });
    } catch (error: unknown) {
      setMsg(error instanceof Error ? error.message : 'Could not add this item to your basket.');
    } finally {
      setBusy(false);
    }
  }

  async function messageArtisan() {
    if (!loggedIn) {
      router.push(`/auth/login?next=/customer/browse/${product.id}`);
      return;
    }

    setBusy(true);
    setMsg('');
    try {
      const response = await fetch('/api/chat/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product_id: product.id }),
      });
      const data = (await response.json()) as {
        status?: string;
        message?: string;
        conversation_id?: number;
      };
      if (!response.ok || data.status !== 'success' || !data.conversation_id) {
        throw new Error(data.message || 'Could not open a conversation with the artisan.');
      }
      router.push(`/customer/account/messages?c=${data.conversation_id}`);
    } catch (error: unknown) {
      setMsg(
        error instanceof Error ? error.message : 'Could not open a conversation with the artisan.'
      );
    } finally {
      setBusy(false);
    }
  }

  if (view === 'message') {
    return (
      <div className="shrink-0">
        <button
          type="button"
          onClick={() => void messageArtisan()}
          disabled={busy}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-abaca-200 bg-canvas px-3 py-1.5 text-xs font-semibold text-charcoal-800 transition hover:border-ochre-400 hover:bg-ochre-50 hover:text-crimson-700 disabled:opacity-50"
        >
          <MessageCircle size={14} className="text-crimson-700" aria-hidden="true" />
          {busy ? 'Opening chat…' : buttonLabel || 'Message artisan'}
        </button>
        {msg && (
          <p role="alert" className="mt-1 text-xs font-semibold text-crimson-700">
            {msg}
          </p>
        )}
      </div>
    );
  }

  if (view === 'product') {
    const outOfStock = effectiveStock <= 0;

    return (
      <div className="mt-3 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-xl font-bold tabular-nums text-crimson-700">
            {peso(productPrice)}
          </p>
          <span
            className={`text-xs font-semibold ${
              outOfStock ? 'text-crimson-700' : 'text-ochre-800'
            }`}
          >
            {outOfStock
              ? product.stock_quantity <= 0
                ? 'Made to order / unavailable'
                : 'Option out of stock'
              : `${effectiveStock} available`}
          </span>
        </div>

        {hasVariations ? (
          <div className="space-y-3">
            {Object.entries(grouped).map(([label, options]) => {
              const currentSelected = selectedVariants[label];
              return (
                <fieldset key={label}>
                  <legend className="mb-1.5 text-xs font-bold text-charcoal-800">
                    {label}:{' '}
                    {currentSelected && (
                      <span className="font-semibold text-crimson-700">{currentSelected.name}</span>
                    )}
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {options.map((option) => {
                      const isSelected = currentSelected?.name === option.name;
                      const optionUnavailable = (Number(option.stock) || 0) <= 0;
                      return (
                        <button
                          key={option.name}
                          type="button"
                          disabled={optionUnavailable}
                          aria-pressed={isSelected}
                          onClick={() => selectVariation(option.typeLabel, option)}
                          className={`min-h-9 rounded-lg border px-3 text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crimson-600 ${
                            optionUnavailable
                              ? 'cursor-not-allowed border-abaca-200 bg-canvas text-charcoal-400 line-through'
                              : isSelected
                                ? 'border-crimson-700 bg-crimson-700 text-white'
                                : 'border-abaca-300 bg-white text-charcoal-800 hover:border-ochre-500 hover:bg-ochre-50'
                          }`}
                        >
                          {option.name}
                          {Number(option.price) > 0 ? ` (+${peso(Number(option.price))})` : ''}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              );
            })}
          </div>
        ) : (
          <p className="text-xs leading-5 text-charcoal-600">
            Each piece is handcrafted by the artisan. Choose a quantity to add it to your basket.
          </p>
        )}

        <QuantityStepper
          value={qty}
          max={Math.max(1, effectiveStock)}
          label="Quantity"
          onChange={handleQtyChange}
          disabled={outOfStock}
        />

        <button
          type="button"
          onClick={() => void addToCart('product')}
          disabled={busy || outOfStock}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-crimson-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-crimson-800 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crimson-700"
        >
          <PackageCheck size={17} aria-hidden="true" />
          {busy
            ? 'Adding…'
            : outOfStock
              ? 'Out of stock'
              : `Add craft to basket · ${peso(productPrice * qty)}`}
        </button>

        {!loggedIn && (
          <p className="text-xs leading-5 text-charcoal-500">
            You’ll be asked to log in when adding items to your basket.
          </p>
        )}

        {msg && <p role="alert" className="text-sm font-semibold text-crimson-800">{msg}</p>}
      </div>
    );
  }

  const formattedDuration = formatDuration(tutorialDetails?.duration_minutes);

  return (
    <section
      id="workshop-booking"
      className="relative min-w-0 scroll-mt-24 overflow-hidden rounded-2xl border border-abaca-200 border-t-2 border-t-ochre-500 bg-white shadow-sm"
    >
      <div className="space-y-4 p-4 sm:p-5">
        <div className="grid gap-3 sm:grid-cols-[minmax(96px,0.7fr)_minmax(0,1.3fr)]">
          <div className="relative min-h-28 overflow-hidden rounded-xl border border-abaca-200 bg-ochre-50 sm:min-h-32">
            {workshopImage ? (
              <Image
                src={workshopImage}
                alt={`${product.tutorial_title || product.name} workshop`}
                fill
                sizes="(max-width: 640px) 100vw, 150px"
                className="object-cover"
              />
            ) : (
              <div className="flex h-full min-h-28 items-center justify-center text-ochre-800 sm:min-h-32">
                <Sparkles size={28} aria-hidden="true" />
              </div>
            )}
          </div>

          <div className="flex min-w-0 flex-col justify-center">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-crimson-700 lg:hidden">
                  <Sparkles size={14} aria-hidden="true" />
                  Workshop available
                </p>
                <h2 className="mt-1 font-serif text-lg font-bold leading-tight text-charcoal-900 lg:mt-0">
                  {product.tutorial_title || 'Cultural workshop'}
                </h2>
              </div>
              <div className="shrink-0 rounded-xl bg-ochre-50 px-2.5 py-1.5 text-right">
                <p className="text-[10px] font-semibold text-charcoal-600">Per attendee</p>
                <p className="text-lg font-bold tabular-nums text-crimson-700">
                  {workshopIsFree ? 'Free' : peso(workshopPrice)}
                </p>
              </div>
            </div>

            <p className="mt-2 text-[11px] font-semibold text-ochre-900">
              {session === null
                ? 'Choose a session below to book'
                : selectedSessionIsFull
                  ? 'This session is fully booked'
                  : selectedTutorialDate?.available_slots != null
                    ? `${selectedTutorialDate.available_slots} seat${selectedTutorialDate.available_slots === 1 ? '' : 's'} left`
                    : 'Seats available'}
            </p>
          </div>
        </div>

        <p className="text-sm leading-5 text-charcoal-600">
          {product.tutorial_description ||
            'Join the artisan for a hands-on introduction to this living craft tradition.'}
        </p>

        {participantReceives.length > 0 && (
          <div className="rounded-xl border border-ochre-200 bg-ochre-50/70 px-3 py-2.5">
            <p className="text-xs font-bold text-charcoal-900">Included in your workshop:</p>
            <ul className="mt-1.5 space-y-1">
              {participantReceives.map((item, index) => (
                <li key={`${item}-${index}`} className="flex items-start gap-1.5 text-xs leading-4 text-charcoal-700">
                  <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-ochre-700" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {tutorialDetails && (
          <div className="flex flex-wrap gap-2">
            {formattedDuration && (
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-canvas px-2.5 py-1.5 text-xs font-semibold text-charcoal-700">
                <Clock3 size={14} className="text-ochre-700" aria-hidden="true" />
                {formattedDuration}
              </span>
            )}
            {tutorialDetails.skill_level && (
              <span className="rounded-lg bg-canvas px-2.5 py-1.5 text-xs font-semibold text-charcoal-700">
                {tutorialDetails.skill_level} level
              </span>
            )}
            {tutorialDetails.languages?.length ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-canvas px-2.5 py-1.5 text-xs font-semibold text-charcoal-700">
                <Languages size={14} className="text-ochre-700" aria-hidden="true" />
                {tutorialDetails.languages.join(', ')}
              </span>
            ) : null}
            {tutorialDetails.materials_provided && (
              <span className="rounded-lg bg-canvas px-2.5 py-1.5 text-xs font-semibold text-charcoal-700">
                {tutorialDetails.materials_provided === 'all'
                  ? 'All materials provided'
                  : tutorialDetails.materials_provided === 'some'
                    ? 'Some materials provided'
                    : 'Bring your own materials'}
              </span>
            )}
          </div>
        )}

        {/* Session Schedule */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-charcoal-900">1. Choose a session</h3>
            {tutorialDates.length > 1 && (
              <span className="text-xs font-semibold text-ochre-800">
                {tutorialDates.length} dates
              </span>
            )}
          </div>

          {tutorialDates.length > 0 ? (
            <div className={`space-y-2 ${tutorialDates.length > 2 ? 'max-h-60 overflow-y-auto pr-1' : ''}`}>
              {tutorialDates.map((date, index) => {
                const isSelected = session === index;
                const slots = date.available_slots;
                const isFull = (slots ?? 1) <= 0;
                return (
                  <label
                    key={`${date.date}-${date.time_start}-${index}`}
                    className={`block cursor-pointer rounded-xl border p-3 transition ${
                      isSelected
                        ? 'border-crimson-600 bg-ochre-50/50 ring-1 ring-crimson-500/20'
                        : 'border-abaca-200 bg-white hover:border-ochre-400'
                    } ${isFull ? 'cursor-not-allowed opacity-60' : ''}`}
                  >
                    <span className="flex items-start gap-2.5">
                      <input
                        type="radio"
                        name={`workshop-session-${product.id}`}
                        checked={isSelected}
                        disabled={isFull}
                        onChange={() => selectSession(index)}
                        className="mt-1 accent-crimson-700"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center justify-between gap-1.5">
                          <time dateTime={date.date} className="text-sm font-bold text-charcoal-900">
                            {formatSessionDate(date.date)}
                          </time>
                          <span className="text-[11px] font-bold text-ochre-900">
                            {isFull
                              ? 'Fully booked'
                              : slots != null
                                ? `${slots} seat${slots === 1 ? '' : 's'} left`
                                : 'Open'}
                          </span>
                        </span>
                        <span className="mt-0.5 flex items-center gap-1.5 text-xs text-charcoal-600">
                          <Clock3 size={13} aria-hidden="true" />
                          {formatTime12h(date.time_start)} – {formatTime12h(date.time_end)}
                        </span>
                        <span className="mt-1 flex items-start gap-1.5 text-xs leading-5 text-charcoal-600">
                          <MapPin size={13} className="mt-1 shrink-0 text-crimson-700" aria-hidden="true" />
                          <span>{sessionVenue(date, product.tutorial_location)}</span>
                        </span>
                        {date.registration_deadline && (
                          <span className="mt-1 block text-[11px] text-charcoal-500">
                            Book by {formatSessionDate(date.registration_deadline)}
                          </span>
                        )}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          ) : (
            <p className="rounded-xl border border-abaca-200 bg-canvas p-3 text-xs leading-5 text-charcoal-600">
              No public session dates are scheduled yet. Message the artisan to arrange a time.
            </p>
          )}

          {(selectedTutorialDate || product.tutorial_location) && (
            <button
              type="button"
              onClick={() =>
                setVenueMap({
                  name: workshopVenue,
                  lat:
                    typeof selectedVenueLat === 'number' && Number.isFinite(selectedVenueLat)
                      ? selectedVenueLat
                      : null,
                  lng:
                    typeof selectedVenueLng === 'number' && Number.isFinite(selectedVenueLng)
                      ? selectedVenueLng
                      : null,
                })
              }
              className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-abaca-200 bg-white px-3 py-2.5 text-left text-xs text-charcoal-700 transition hover:border-ochre-400 hover:bg-ochre-50/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ochre-700"
            >
              <MapPin size={16} className="shrink-0 text-crimson-700" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block font-bold text-charcoal-900">Workshop venue</span>
                <span className="mt-0.5 block truncate">{workshopVenue}</span>
              </span>
              <span className="shrink-0 font-semibold text-crimson-700">View map</span>
            </button>
          )}
        </div>

        {/* Clean Accordion for Learnings & Preparation */}
        {hasExtraWorkshopInfo && (
          <details className="rounded-xl border border-abaca-200 bg-white">
            <summary className="cursor-pointer px-3 py-2.5 text-sm font-bold text-charcoal-800">
              What you’ll learn & prepare
            </summary>
            <div className="space-y-2.5 border-t border-abaca-100 px-3 py-3 text-xs leading-5 text-charcoal-700">
              {tutorialLearnings.length > 0 && (
                <div>
                  <p className="font-bold text-charcoal-900">You’ll learn</p>
                  <ul className="ml-4 mt-1 list-disc space-y-0.5">
                    {tutorialLearnings.map((learning, index) => (
                      <li key={`${learning}-${index}`}>{learning}</li>
                    ))}
                  </ul>
                </div>
              )}
              {bringItems.length > 0 && (
                <p>
                  <strong className="text-charcoal-900">Bring:</strong> {bringItems.join(' · ')}
                </p>
              )}
              {feeInclusion && (
                <p>
                  <strong className="text-charcoal-900">Fee includes:</strong> {feeInclusion}
                </p>
              )}
              {tutorialDetails?.attendance_instructions?.trim() && (
                <p>
                  <strong className="text-charcoal-900">Before attending:</strong>{' '}
                  {tutorialDetails.attendance_instructions}
                </p>
              )}
              {tutorialDetails?.additional_notes?.trim() && (
                <p>{tutorialDetails.additional_notes}</p>
              )}
            </div>
          </details>
        )}

        {/* Attendee Selection */}
        <div className="space-y-2.5">
          <fieldset>
            <legend className="mb-2 text-sm font-bold text-charcoal-900">2. Who is this booking for?</legend>
            <div className="grid grid-cols-2 gap-2">
              <label
                className={`flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border px-2 text-xs font-semibold transition ${
                  attendeeFor === 'self'
                    ? 'border-crimson-600 bg-crimson-50 text-crimson-900'
                    : 'border-abaca-300 bg-white text-charcoal-700 hover:bg-canvas'
                }`}
              >
                <input
                  type="radio"
                  name={`attendee-for-${product.id}`}
                  checked={attendeeFor === 'self'}
                  onChange={() => {
                    setAttendeeFor('self');
                    setMsg('');
                  }}
                  className="accent-crimson-700"
                />
                For myself
              </label>
              <label
                className={`flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border px-2 text-xs font-semibold transition ${
                  attendeeFor === 'others'
                    ? 'border-crimson-600 bg-crimson-50 text-crimson-900'
                    : 'border-abaca-300 bg-white text-charcoal-700 hover:bg-canvas'
                }`}
              >
                <input
                  type="radio"
                  name={`attendee-for-${product.id}`}
                  checked={attendeeFor === 'others'}
                  onChange={() => {
                    setAttendeeFor('others');
                    setMsg('');
                  }}
                  className="accent-crimson-700"
                />
                Someone else
              </label>
            </div>
          </fieldset>

          {attendeeFor === 'others' && (
            <div className="rounded-xl border border-ochre-200 bg-ochre-50/50 p-3">
              <label
                htmlFor={`attendee-name-${product.id}`}
                className="block text-xs font-bold text-charcoal-900"
              >
                Attendee full name
              </label>
              <input
                id={`attendee-name-${product.id}`}
                type="text"
                autoComplete="name"
                maxLength={100}
                value={attendeeName}
                onChange={(event) => {
                  setAttendeeName(event.target.value);
                  setMsg('');
                }}
                placeholder="Enter full name for the workshop pass"
                className="input mt-1.5 min-h-10 text-xs"
              />
            </div>
          )}
        </div>

        {msg && (
          <p role="alert" className="rounded-lg bg-crimson-50 px-3 py-2 text-sm font-semibold text-crimson-800">
            {msg}
          </p>
        )}

        <div className="flex items-start gap-2 rounded-xl border border-crimson-200 bg-crimson-50/70 px-3 py-2.5 text-xs leading-5 text-crimson-900">
          <AlertCircle size={15} className="mt-0.5 shrink-0 text-crimson-700" aria-hidden="true" />
          <p>
            <strong className="font-bold">Booking policy:</strong> Once paid, there is{' '}
            <strong className="font-bold">no refund</strong> and{' '}
            <strong className="font-bold">no cancellation</strong> of bookings.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void addToCart('workshop')}
          disabled={busy || session === null || selectedSessionIsFull}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-crimson-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-crimson-800 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crimson-700"
        >
          <CalendarDays size={17} aria-hidden="true" />
          {busy
            ? 'Adding…'
            : session === null
              ? 'Select a session to book'
              : selectedSessionIsFull
                ? 'Selected session is full'
                : workshopIsFree
                  ? 'Reserve 1 free seat'
                  : `Add workshop to basket · ${peso(workshopPrice)}`}
        </button>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-abaca-100 pt-3">
          <Link
            href={`/customer/account/report?type=experience&id=${product.id}`}
            className="inline-flex min-h-9 items-center rounded-lg px-2 text-xs font-semibold text-crimson-700 transition hover:bg-crimson-50"
          >
            Report this workshop
          </Link>
          <button
            type="button"
            onClick={() => void messageArtisan()}
            disabled={busy}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-charcoal-600 transition hover:bg-canvas hover:text-crimson-700 disabled:opacity-50"
          >
            <MessageCircle size={15} aria-hidden="true" />
            Message artisan
          </button>
        </div>

        {!loggedIn && (
          <p className="text-xs leading-5 text-charcoal-500">
            You’ll be asked to log in or create a customer account when booking.
          </p>
        )}
      </div>

      {venueMap && (
        <div
          className="fixed inset-0 z-[160] flex items-center justify-center overflow-y-auto bg-charcoal-950/70 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setVenueMap(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="workshop-venue-map-title"
            className="my-auto max-h-[90vh] w-full max-w-3xl overflow-y-auto overscroll-contain rounded-2xl border border-abaca-200 bg-white p-4 shadow-2xl sm:p-6"
          >
            <div className="-mx-4 -mt-4 sticky top-0 z-20 flex items-start justify-between gap-3 border-b border-abaca-100 bg-white px-4 pb-3 pt-4 sm:-mx-6 sm:-mt-6 sm:px-6 sm:pt-6">
              <div className="min-w-0">
                <h2 id="workshop-venue-map-title" className="font-serif text-xl font-bold text-charcoal-900">
                  Workshop venue
                </h2>
                <p className="mt-1 text-sm leading-5 text-charcoal-600">{venueMap.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setVenueMap(null)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-charcoal-600 transition hover:bg-canvas hover:text-charcoal-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crimson-700"
                aria-label="Close venue map"
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            {venueMap.lat != null && venueMap.lng != null ? (
              <div className="mt-4 overflow-hidden rounded-xl border border-abaca-200">
                <ExperienceMap
                  lat={venueMap.lat}
                  lng={venueMap.lng}
                  locationName={venueMap.name}
                  artisanPhone={artisanPhone}
                  height="min(55vh, 520px)"
                  allowFullscreen={false}
                />
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-abaca-200 bg-canvas p-4 text-sm leading-6 text-charcoal-600">
                A map pin has not been added for this venue yet. You can still search the address in Google Maps.
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(venueMap.name)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex min-h-10 items-center rounded-lg bg-charcoal-900 px-3 py-2 text-xs font-bold text-ochre-300 transition hover:bg-charcoal-800"
                >
                  Search this venue in Google Maps
                </a>
              </div>
            )}
          </section>
        </div>
      )}
    </section>
  );
}
