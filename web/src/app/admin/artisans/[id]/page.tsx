import { notFound } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, MapPin, Package, ShieldCheck, Store } from 'lucide-react';
import { getArtisanFull, listArtisanProducts } from '@/lib/db';
import { getVerificationDocUrl } from '@/lib/storage';
import { evaluateVerificationRules, rulesSummary, VERIFICATION_CRITERIA_COUNT } from '@/lib/verificationRules';
import ArtisanReviewClient from './ArtisanReviewClient';

export const dynamic = 'force-dynamic';

const HEADER_STATUS: Record<string, { label: string; cls: string }> = {
  pending: {
    label: 'Pending Review',
    cls: 'border-ochre-300/60 bg-ochre-200/20 text-ochre-100',
  },
  approved: {
    label: 'Approved Artisan',
    cls: 'border-emerald-300/50 bg-emerald-500/20 text-emerald-100',
  },
  rejected: {
    label: 'Rejected',
    cls: 'border-red-300/50 bg-red-500/20 text-red-100',
  },
  suspended: {
    label: 'Suspended',
    cls: 'border-white/25 bg-white/10 text-white/85',
  },
};

export default async function AdminArtisanReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const artisan = await getArtisanFull(Number(id));
  if (!artisan) notFound();
  const products = await listArtisanProducts(artisan.id);

  const savedRules = artisan.verification_criteria ?? [];
  const savedRulesWithoutCraftEvidence = savedRules
    .filter((rule) => rule.label !== 'Craft Production Evidence')
    .map((rule, index) => ({ ...rule, id: String(index + 1) }));
  const rules = savedRules.length === VERIFICATION_CRITERIA_COUNT
    ? savedRules
    : savedRulesWithoutCraftEvidence.length === VERIFICATION_CRITERIA_COUNT
      ? savedRulesWithoutCraftEvidence
      : evaluateVerificationRules({
          idType: artisan.id_type,
          detectedIdType: null,
          idDocumentsReadable: null,
          duplicateId: null,
          livenessPassed: artisan.liveness_status === 'passed' ? true :
            artisan.liveness_status === 'manual_review' ? false : null,
          faceMatched: artisan.face_matched,
          duplicateFaceMatch: artisan.duplicate_face_match,
          dob: artisan.dob,
          dobFromOcr: false,
          idAddress: null,
          productSamplesStatus: 'fail',
          craftType: artisan.craft_type,
          businessName: artisan.business_name,
          indigenousAffiliation: artisan.indigenous_affiliation,
        });
  const summary = rulesSummary(rules);
  const selfieSubmitted = Boolean(
    artisan.selfie_path ||
    artisan.face_matched !== null ||
    artisan.liveness_status ||
    artisan.liveness_challenges?.length,
  );
  const productSamplePaths = [
    ...(Array.isArray(artisan.product_sample_paths)
      ? artisan.product_sample_paths.filter((path): path is string => typeof path === 'string' && Boolean(path))
      : []),
    artisan.product_sample_1_path,
    artisan.product_sample_2_path,
  ].filter((path, index, paths): path is string =>
    typeof path === 'string' && Boolean(path) && paths.indexOf(path) === index,
  );

  // Signed URLs (5 min) for every submitted evidence image.
  const evidenceSources = [
    { key: 'id_front', label: 'ID front', path: artisan.id_document_path },
    { key: 'id_back', label: 'ID back', path: artisan.id_document_back_path },
    { key: 'affiliation', label: 'Affiliation evidence', path: artisan.affiliation_document_path },
    ...productSamplePaths.map((path, index) => ({
      key: `sample-${index + 1}`,
      label: `Product sample ${index + 1}`,
      path,
    })),
  ];
  const evidence = await Promise.all(
    evidenceSources.map(async (e) => {
      let url: string | null = null;
      let urlError = false;
      if (e.path) {
        try {
          url = await getVerificationDocUrl(e.path);
        } catch (error) {
          urlError = true;
          console.error('[admin artisan review] evidence signing failed', {
            artisanId: artisan.id,
            evidenceKey: e.key,
            error: error instanceof Error ? error.message : 'Unknown storage error',
          });
        }
      }
      return { key: e.key, label: e.label, submitted: Boolean(e.path), url, urlError };
    }),
  );

  const applicationSubmitted = artisan.application_submitted !== false;
  const headerBadge = applicationSubmitted
    ? (HEADER_STATUS[artisan.verification_status] ?? HEADER_STATUS.pending)
    : { label: 'Unverified (Not Submitted)', cls: 'border-white/25 bg-white/10 text-white/85' };

  return (
    <main className="mx-auto max-w-7xl space-y-6 pb-10 font-sans">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/admin/artisans"
          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-abaca-200 bg-white px-3.5 text-sm font-semibold text-charcoal-800 shadow-2xs transition hover:border-ochre-400 hover:bg-ochre-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ochre-700"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Back to artisan directory
        </Link>
        <span className="text-xs font-semibold text-abaca-700">
          Account ID #{artisan.id}
        </span>
      </div>

      <header className="relative isolate overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-[#4b1717] via-[#7f2422] to-[#9E2A2B] px-6 py-6 text-white shadow-lg sm:px-8 sm:py-8">
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 opacity-[0.12]"
          style={{ backgroundImage: "url('/images/kalinga-weave.svg')", backgroundSize: '240px' }}
        />
        <div aria-hidden="true" className="absolute -right-20 -top-32 -z-10 h-80 w-80 rounded-full border border-white/10" />

        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            {artisan.profile_picture ? (
              <img
                src={artisan.profile_picture}
                alt={`${artisan.name}'s profile`}
                className="h-16 w-16 shrink-0 rounded-full border-2 border-ochre-300 bg-white/10 object-cover shadow-md sm:h-20 sm:w-20"
              />
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 border-ochre-300 bg-white/10 font-serif text-2xl font-bold text-ochre-200 sm:h-20 sm:w-20 sm:text-3xl">
                {artisan.name.trim().charAt(0).toUpperCase() || 'A'}
              </div>
            )}

            <div className="min-w-0">
              <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-ochre-200">
                <ShieldCheck size={14} aria-hidden="true" />
                Artisan application review
              </p>
              <h1 className="mt-1.5 break-words font-serif text-2xl font-bold leading-tight sm:text-3xl">
                {artisan.name}
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/80">
                {(artisan.business_name || artisan.craft_type) && (
                  <span className="inline-flex items-center gap-1.5">
                    <Store size={13} className="text-ochre-200" aria-hidden="true" />
                    {artisan.business_name || artisan.craft_type}
                  </span>
                )}
                {artisan.location && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin size={13} className="text-ochre-200" aria-hidden="true" />
                    {artisan.location}
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Package size={13} className="text-ochre-200" aria-hidden="true" />
                  {products.length} {products.length === 1 ? 'product' : 'products'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold ${headerBadge.cls}`}>
              {headerBadge.label}
            </span>
          </div>
        </div>
      </header>

      <ArtisanReviewClient
        key={artisan.id}
        artisan={{
          id: artisan.id, name: artisan.name, email: artisan.email, phone: artisan.phone,
          location: artisan.location, craft_type: artisan.craft_type, business_name: artisan.business_name,
          bio: artisan.bio, profile_picture: artisan.profile_picture ?? null, status: artisan.verification_status,
          application_submitted: applicationSubmitted,
          id_number: artisan.id_number ?? null, id_type: artisan.id_type ?? null, dob: artisan.dob ?? null,
          id_expiry_date: artisan.id_expiry_date ?? null, id_expiry_checked: artisan.id_expiry_checked ?? false,
          face_matched: artisan.face_matched ?? null, face_confidence: artisan.face_confidence ?? null,
          duplicate_face_match: artisan.duplicate_face_match ?? null,
          liveness_status: artisan.liveness_status ?? null,
          liveness_challenges: Array.isArray(artisan.liveness_challenges) ? artisan.liveness_challenges : [],
          liveness_verified_at: artisan.liveness_verified_at ?? null,
          registration_notes: artisan.registration_notes ?? null,
          verification_decision: artisan.verification_decision ?? 'manual_review',
          indigenous_affiliation: artisan.indigenous_affiliation ?? null,
          has_id_docs: Boolean(artisan.id_document_path),
        }}
        productCount={products.length}
        rules={rules}
        ruleSummary={summary}
        selfieSubmitted={selfieSubmitted}
        evidence={evidence}
      />
    </main>
  );
}
