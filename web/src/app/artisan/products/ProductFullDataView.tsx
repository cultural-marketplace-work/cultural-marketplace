'use client';

import Link from 'next/link';
import {
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  Clock3,
  Film,
  Image as ImageIcon,
  Layers,
  MapPin,
  Tag,
} from 'lucide-react';
import type { Product, TutorialDate, TutorialDetails } from '@/lib/types';
import { normalizeTutorialLearningOutcomes } from '@/lib/tutorialLearningOutcomes';

export interface ProductOrderStats {
  orderCount: number;
  unitsSold: number;
  workshopSeats: number;
}

export const peso = (amount: number) =>
  `₱${Number(amount || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export function formatProductDate(value?: string | null): string {
  if (!value) return '—';
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(value.trim()) ? `${value.trim()}T12:00:00` : value;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatTime12h(value?: string | null): string {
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

function formatDuration(minutes?: number | null): string | null {
  if (!minutes || minutes <= 0) return null;
  if (minutes < 60) return `${minutes} min`;
  const hrs = Math.floor(minutes / 60);
  const rem = minutes % 60;
  const hrLabel = `${hrs} ${hrs === 1 ? 'hr' : 'hrs'}`;
  return rem > 0 ? `${hrLabel} ${rem} min (${minutes} min)` : `${hrLabel} (${minutes} min)`;
}

function formatMaterialsProvided(value?: TutorialDetails['materials_provided']): string | null {
  switch (value) {
    case 'all':
      return 'All materials provided';
    case 'some':
      return 'Some materials provided';
    case 'bring_own':
      return 'Bring your own materials';
    default:
      return null;
  }
}

export function formatNfcStatus(status?: string | null): string {
  switch (status) {
    case 'active':
      return 'Active';
    case 'awaiting_write':
      return 'Awaiting card write';
    case 'inactive':
      return 'Inactive';
    case 'lost':
      return 'Lost / replaced';
    default:
      return status ? status.replace(/_/g, ' ') : 'Not active';
  }
}

function formatSessionVenue(session: TutorialDate, fallback?: string | null): string {
  const structured = [
    session.venue_meeting_place,
    session.venue_street,
    session.venue_barangay,
    session.venue_municipality,
    session.venue_province,
  ].filter((part): part is string => Boolean(part?.trim()));
  if (structured.length > 0) return structured.join(', ');
  if (session.location?.trim()) return session.location.trim();
  return fallback?.trim() || 'Venue not specified';
}

function isMediaUrl(value?: string | null): value is string {
  return Boolean(value && (/^https?:\/\//i.test(value) || value.startsWith('/')));
}

export function parseMaterialChips(raw?: string | null): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function getStatusMeta(status: Product['status']) {
  if (status === 'active') {
    return {
      label: 'Published',
      badgeClass: 'border-ochre-300 bg-ochre-100 text-ochre-950',
      toggleLabel: 'Unpublish',
      locked: false,
    };
  }
  if (status === 'pending_review') {
    return {
      label: 'Pending review',
      badgeClass: 'border-amber-300 bg-amber-100 text-amber-950',
      toggleLabel: 'Awaiting review',
      locked: true,
    };
  }
  return {
    label: 'Unpublished',
    badgeClass: 'border-stone-300 bg-stone-100 text-stone-700',
    toggleLabel: 'Publish',
    locked: false,
  };
}

export default function ProductFullDataView({
  product,
  orderStats,
  onPreviewImage,
  compact = false,
}: {
  product: Product;
  orderStats?: ProductOrderStats;
  onPreviewImage: (url: string, caption: string) => void;
  compact?: boolean;
}) {
  const productGallery = product.product_gallery ?? [];
  const tutorialGallery = product.tutorial_gallery ?? [];
  const materials = parseMaterialChips(product.materials_used);
  const variations = product.variations_data ?? [];
  const tutorialDates = product.tutorial_dates ?? [];
  const tutorialDetails = product.tutorial_details;
  const tutorialLearnings = normalizeTutorialLearningOutcomes(product.tutorial_learnings);
  const hasAnyTutorialData =
    product.has_tutorial ||
    Boolean(
      product.tutorial_title ||
        product.tutorial_description ||
        product.tutorial_location ||
        tutorialDates.length ||
        tutorialLearnings.length ||
        product.tutorial_things_to_bring ||
        tutorialGallery.length ||
        tutorialDetails
    );

  const formattedTutorialVenue = tutorialDetails
    ? [
        tutorialDetails.venue_name,
        tutorialDetails.complete_address ||
          [tutorialDetails.barangay, tutorialDetails.municipality, tutorialDetails.province]
            .filter(Boolean)
            .join(', '),
      ]
        .filter((part): part is string => Boolean(part?.trim()))
        .join(' — ')
    : '';

  return (
    <div className={compact ? 'space-y-2.5 text-xs' : 'space-y-4 text-xs'}>
      {/* Metadata & Pricing Summary */}
      <dl className="grid grid-cols-2 gap-2 rounded-xl border border-[#E6DDC8] bg-white p-3 sm:grid-cols-4">
        <div>
          <dt className="text-[10px] font-semibold uppercase tracking-wide text-stone-500">Product ID</dt>
          <dd className="mt-0.5 font-mono text-xs font-bold text-[#45413D]">#{product.id}</dd>
        </div>
        <div>
          <dt className="text-[10px] font-semibold uppercase tracking-wide text-stone-500">Created</dt>
          <dd className="mt-0.5 text-xs font-semibold text-[#45413D]">{formatProductDate(product.created_at)}</dd>
        </div>
        <div>
          <dt className="text-[10px] font-semibold uppercase tracking-wide text-stone-500">Pricing mode</dt>
          <dd className="mt-0.5 text-xs font-semibold text-[#45413D]">
            {product.variation_pricing ? 'Per-variation' : 'Base price'}
          </dd>
        </div>
        <div>
          <dt className="text-[10px] font-semibold uppercase tracking-wide text-stone-500">Shop orders</dt>
          <dd className="mt-0.5 text-xs font-semibold text-[#45413D]">
            {orderStats && orderStats.orderCount > 0
              ? `${orderStats.orderCount} (${orderStats.unitsSold} sold)`
              : '0 orders'}
          </dd>
        </div>
      </dl>

      {/* Full Description & Materials */}
      <div className="space-y-2.5 rounded-xl border border-[#E6DDC8] bg-white p-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-stone-500">Full description</p>
          <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-stone-700">
            {product.description?.trim() || 'No description provided.'}
          </p>
        </div>
        <div className="border-t border-[#E6DDC8]/70 pt-2">
          <p className="text-[10px] font-bold uppercase tracking-wider text-stone-500">Materials used</p>
          {materials.length > 0 ? (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {materials.map((material) => (
                <span
                  key={material}
                  className="rounded-full border border-abaca-200 bg-canvas px-2.5 py-0.5 text-[11px] font-medium text-charcoal-800"
                >
                  {material}
                </span>
              ))}
            </div>
          ) : (
            <p className="mt-1 text-xs text-stone-500">Not specified</p>
          )}
        </div>
      </div>

      {/* Media: Cover, Gallery & Video */}
      <div className="space-y-2 rounded-xl border border-[#E6DDC8] bg-white p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-stone-500">
            <ImageIcon size={12} className="text-[#C5832B]" aria-hidden="true" />
            Photos &amp; media
          </p>
          <span className="text-[11px] text-stone-500">
            Cover: {product.image_path ? 'Set' : 'Not set'} · Gallery: {productGallery.length}
          </span>
        </div>

        {productGallery.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {productGallery.map((url, index) => (
              <button
                key={`${url}-${index}`}
                type="button"
                onClick={() => onPreviewImage(url, `${product.name} — Gallery photo ${index + 1}`)}
                aria-label={`View gallery photo ${index + 1} for ${product.name}`}
                className="group relative h-14 w-14 overflow-hidden rounded-lg border border-abaca-200 bg-canvas transition hover:border-ochre-500"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={url}
                  alt={`${product.name} gallery ${index + 1}`}
                  className="h-full w-full object-cover transition group-hover:scale-105"
                  loading="lazy"
                />
              </button>
            ))}
          </div>
        ) : (
          <p className="text-xs text-stone-500">No extra gallery photos uploaded.</p>
        )}

        <div className="flex flex-wrap items-center gap-2 border-t border-[#E6DDC8]/70 pt-2 text-xs text-stone-600">
          <Film size={13} className="shrink-0 text-[#C5832B]" aria-hidden="true" />
          <span className="font-semibold text-stone-700">Video:</span>
          {isMediaUrl(product.video_path) ? (
            <a
              href={product.video_path}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-crimson-700 hover:underline"
            >
              Open attached video <ArrowUpRight size={12} aria-hidden="true" />
            </a>
          ) : (
            <span className="break-all font-mono text-[11px] text-stone-500">
              {product.video_path || 'None'}
            </span>
          )}
        </div>
      </div>

      {/* Options & Variations */}
      <div className="space-y-2 rounded-xl border border-[#E6DDC8] bg-white p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-stone-500">
            <Layers size={12} className="text-[#C5832B]" aria-hidden="true" />
            Options &amp; variations
          </p>
          <span className="text-[11px] font-semibold text-stone-600">
            {product.has_variations ? `${variations.length} option${variations.length === 1 ? '' : 's'}` : 'One standard design'}
          </span>
        </div>

        {product.has_variations && variations.length > 0 ? (
          <div className="grid gap-2 sm:grid-cols-2">
            {variations.map((v, index) => {
              const extraPrice = Number(v.price) || 0;
              const totalPrice = Number(product.price) + extraPrice;
              return (
                <div
                  key={`${v.type}-${v.name}-${index}`}
                  className="flex items-center gap-2 rounded-lg border border-abaca-200/80 bg-canvas/70 p-2"
                >
                  {v.image_path ? (
                    <button
                      type="button"
                      onClick={() => onPreviewImage(v.image_path!, `${product.name} — ${v.typeLabel || v.type}: ${v.name}`)}
                      aria-label={`View photo for ${v.typeLabel || v.type} ${v.name}`}
                      className="relative h-9 w-9 shrink-0 overflow-hidden rounded-md border border-abaca-200 bg-white"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={v.image_path}
                        alt={`${v.typeLabel || v.type} ${v.name}`}
                        className={`h-full w-full ${v.image_fit === 'contain' ? 'object-contain' : 'object-cover'}`}
                        loading="lazy"
                      />
                    </button>
                  ) : (
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-abaca-200 bg-white text-[10px] font-bold text-ochre-800">
                      {(v.typeLabel || v.type || 'Opt').slice(0, 3)}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-charcoal-900">
                      {v.typeLabel || v.type}: {v.name}
                    </p>
                    <p className="text-[11px] tabular-nums text-stone-600">
                      {v.stock} in stock · {extraPrice > 0 ? `+${peso(extraPrice)} (${peso(totalPrice)})` : 'Base price'}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-stone-500">
            {product.has_variations ? 'Variations enabled, no options configured yet.' : 'No size, color, or pattern options.'}
          </p>
        )}
      </div>

      {/* NFC Authenticity Tag */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E6DDC8] bg-white p-3">
        <div className="flex min-w-0 items-start gap-2">
          <Tag size={14} className="mt-0.5 shrink-0 text-[#C5832B]" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-stone-500">NFC authenticity tag</p>
            {product.nfc_tag_id ? (
              <p className="mt-0.5 break-all font-mono text-xs font-semibold text-charcoal-900">
                {product.nfc_tag_id}{' '}
                <span className="font-sans text-[11px] font-medium text-stone-500">
                  ({formatNfcStatus(product.nfc_tag_status)})
                </span>
              </p>
            ) : (
              <p className="mt-0.5 text-xs text-stone-500">
                Not registered yet
                {product.nfc_tag_status ? ` (${formatNfcStatus(product.nfc_tag_status)})` : ''}
              </p>
            )}
          </div>
        </div>
        {product.nfc_tag_id && product.nfc_tag_status === 'active' && (
          <Link
            href={`/verify/${encodeURIComponent(product.nfc_tag_id)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-ochre-300 bg-ochre-50 px-2.5 py-1 text-[11px] font-semibold text-ochre-900 hover:bg-ochre-100"
          >
            Verify page <ArrowUpRight size={12} aria-hidden="true" />
          </Link>
        )}
      </div>

      {/* Workshop / Tutorial Complete Data */}
      {hasAnyTutorialData && (
        <section
          aria-label={`Workshop details for ${product.name}`}
          className="space-y-3 rounded-xl border border-[#D8D1C4] bg-white p-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#E6DDC8] pb-2">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#C5832B]">
                <BookOpen size={12} aria-hidden="true" />
                Workshop &amp; tutorial
              </p>
              <h4 className="mt-0.5 break-words font-serif text-sm font-bold text-[#45413D]">
                {product.tutorial_title || product.name}
              </h4>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <span className="rounded-full border border-abaca-200 bg-canvas px-2 py-0.5 text-[10px] font-semibold text-stone-700">
                {product.has_tutorial ? 'Enabled' : 'Disabled'}
              </span>
              {product.tutorial_status && (
                <span className="rounded-full border border-ochre-200 bg-ochre-50 px-2 py-0.5 text-[10px] font-semibold capitalize text-ochre-900">
                  {product.tutorial_status.replace(/_/g, ' ')}
                </span>
              )}
            </div>
          </div>

          {product.tutorial_description && (
            <p className="whitespace-pre-line text-xs leading-relaxed text-stone-700">
              {product.tutorial_description}
            </p>
          )}

          {tutorialGallery.length > 0 && (
            <div>
              <p className="text-[11px] font-semibold text-stone-600">Workshop photos ({tutorialGallery.length})</p>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {tutorialGallery.map((url, index) => (
                  <button
                    key={`${url}-${index}`}
                    type="button"
                    onClick={() => onPreviewImage(url, `${product.tutorial_title || product.name} — Workshop photo ${index + 1}`)}
                    aria-label={`View workshop photo ${index + 1}`}
                    className="relative h-12 w-16 overflow-hidden rounded-lg border border-abaca-200 bg-canvas hover:border-ochre-500"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt={`Workshop photo ${index + 1}`} className="h-full w-full object-cover" loading="lazy" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {tutorialDetails && (
            <div className="space-y-2 rounded-lg border border-abaca-100 bg-canvas/60 p-2.5">
              <div className="flex flex-wrap gap-1.5">
                {tutorialDetails.category && (
                  <span className="rounded-md border border-abaca-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-stone-700">
                    Category: {tutorialDetails.category}
                  </span>
                )}
                {tutorialDetails.skill_level && (
                  <span className="rounded-md border border-abaca-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-stone-700">
                    Level: {tutorialDetails.skill_level}
                  </span>
                )}
                {formatDuration(tutorialDetails.duration_minutes) && (
                  <span className="rounded-md border border-abaca-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-stone-700">
                    Duration: {formatDuration(tutorialDetails.duration_minutes)}
                  </span>
                )}
                {tutorialDetails.languages?.length > 0 && (
                  <span className="rounded-md border border-abaca-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-stone-700">
                    Languages: {tutorialDetails.languages.join(', ')}
                  </span>
                )}
                {formatMaterialsProvided(tutorialDetails.materials_provided) && (
                  <span className="rounded-md border border-abaca-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-stone-700">
                    {formatMaterialsProvided(tutorialDetails.materials_provided)}
                  </span>
                )}
              </div>

              <dl className="grid gap-1 text-[11px] leading-5 text-stone-700">
                {tutorialDetails.materials_requirements && (
                  <div>
                    <dt className="inline font-bold text-stone-800">Materials requirements: </dt>
                    <dd className="inline">{tutorialDetails.materials_requirements}</dd>
                  </div>
                )}
                {tutorialDetails.participants_receive && (
                  <div>
                    <dt className="inline font-bold text-stone-800">Participants receive: </dt>
                    <dd className="inline whitespace-pre-line">{tutorialDetails.participants_receive}</dd>
                  </div>
                )}
                {tutorialDetails.fee_inclusion && (
                  <div>
                    <dt className="inline font-bold text-stone-800">Fee includes: </dt>
                    <dd className="inline">{tutorialDetails.fee_inclusion}</dd>
                  </div>
                )}
                {tutorialDetails.attendance_instructions && (
                  <div>
                    <dt className="inline font-bold text-stone-800">Attendance instructions: </dt>
                    <dd className="inline">{tutorialDetails.attendance_instructions}</dd>
                  </div>
                )}
                {tutorialDetails.additional_notes && (
                  <div>
                    <dt className="inline font-bold text-stone-800">Additional notes: </dt>
                    <dd className="inline">{tutorialDetails.additional_notes}</dd>
                  </div>
                )}
                {tutorialDetails.landmark && (
                  <div>
                    <dt className="inline font-bold text-stone-800">Landmark: </dt>
                    <dd className="inline">{tutorialDetails.landmark}</dd>
                  </div>
                )}
              </dl>
            </div>
          )}

          {product.tutorial_things_to_bring && (
            <p className="text-xs text-stone-700">
              <strong className="font-semibold text-stone-800">Things to bring:</strong>{' '}
              {product.tutorial_things_to_bring}
            </p>
          )}

          {tutorialLearnings.length > 0 && (
            <div>
              <p className="text-[11px] font-semibold text-stone-600">What learners will gain</p>
              <ul className="mt-1 flex flex-wrap gap-1.5">
                {tutorialLearnings.map((outcome, index) => (
                  <li
                    key={`${outcome}-${index}`}
                    className="inline-flex items-center gap-1 rounded-full border border-ochre-200 bg-ochre-50/70 px-2.5 py-0.5 text-[11px] font-medium text-charcoal-800"
                  >
                    <CheckCircle2 size={11} className="shrink-0 text-ochre-700" aria-hidden="true" />
                    {outcome}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {(product.tutorial_location || formattedTutorialVenue || (product.tutorial_lat != null && product.tutorial_lng != null)) && (
            <div className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-abaca-100 bg-canvas/50 px-2.5 py-2 text-xs text-stone-700">
              <div className="flex min-w-0 items-start gap-2">
                <MapPin size={13} className="mt-0.5 shrink-0 text-crimson-700" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-semibold text-stone-800">
                    {formattedTutorialVenue || product.tutorial_location || 'Workshop venue'}
                  </p>
                  {formattedTutorialVenue && product.tutorial_location && formattedTutorialVenue !== product.tutorial_location && (
                    <p className="text-[11px] text-stone-500">{product.tutorial_location}</p>
                  )}
                  {product.tutorial_lat != null && product.tutorial_lng != null && (
                    <p className="font-mono text-[10px] text-stone-500">
                      GPS: {product.tutorial_lat}, {product.tutorial_lng}
                    </p>
                  )}
                </div>
              </div>
              {product.tutorial_lat != null && product.tutorial_lng != null && (
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${product.tutorial_lat},${product.tutorial_lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-crimson-700 hover:underline"
                >
                  Map <ArrowUpRight size={11} aria-hidden="true" />
                </a>
              )}
            </div>
          )}

          <div>
            <p className="text-[11px] font-semibold text-stone-600">Scheduled sessions ({tutorialDates.length})</p>
            {tutorialDates.length > 0 ? (
              <ul className="mt-1.5 space-y-1.5">
                {tutorialDates.map((session, index) => {
                  const sessionPrice = Number(session.price ?? 0);
                  return (
                    <li
                      key={`${session.date}-${session.time_start}-${index}`}
                      className="rounded-lg border border-abaca-200/80 bg-canvas/50 p-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-[#45413D]">{formatProductDate(session.date)}</span>
                        <span className="font-bold text-[#C5832B]">
                          {sessionPrice === 0 ? 'FREE / person' : `${peso(sessionPrice)} / person`}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-stone-600">
                        <span className="inline-flex items-center gap-1">
                          <Clock3 size={11} className="text-ochre-700" aria-hidden="true" />
                          {formatTime12h(session.time_start)} – {formatTime12h(session.time_end)}
                        </span>
                        {session.available_slots != null && <span>{session.available_slots} slots</span>}
                        {session.registration_deadline && (
                          <span>Deadline: {formatProductDate(session.registration_deadline)}</span>
                        )}
                      </div>
                      <p className="mt-1 flex items-start gap-1 text-[11px] text-stone-600">
                        <MapPin size={11} className="mt-0.5 shrink-0 text-crimson-700" aria-hidden="true" />
                        <span>
                          {formatSessionVenue(session, product.tutorial_location)}
                          {session.venue_landmark ? ` (Landmark: ${session.venue_landmark})` : ''}
                        </span>
                      </p>
                      {session.lat && session.lng && (
                        <p className="mt-0.5 font-mono text-[10px] text-stone-500">
                          GPS: {session.lat}, {session.lng}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-1 text-xs text-stone-500">No session dates scheduled yet.</p>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
