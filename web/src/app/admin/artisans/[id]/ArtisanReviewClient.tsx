'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  BadgeCheck,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  ClipboardCheck,
  Eye,
  EyeOff,
  FileImage,
  FileText,
  Fingerprint,
  ImageOff,
  KeyRound,
  Package,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import type { RuleResult, VerificationDecision } from '@/lib/verificationRules';
import { LogoLoadingOverlay } from '@/components/LogoLoading';

interface EvidenceItem {
  key: string;
  label: string;
  submitted: boolean;
  url: string | null;
  urlError?: boolean;
}

interface Props {
  artisan: {
    id: number; name: string; email: string; phone: string | null; location: string | null;
    craft_type: string | null; business_name: string | null; bio: string | null; profile_picture: string | null; status: string; application_submitted: boolean;
    id_number: string | null; id_type: string | null; dob: string | null; id_expiry_date: string | null; id_expiry_checked: boolean;
    has_id_docs: boolean;
    indigenous_affiliation: string | null;
    face_matched: boolean | null; face_confidence: number | null; duplicate_face_match: boolean | null;
    liveness_status: 'passed' | 'manual_review' | null; liveness_challenges: string[]; liveness_verified_at: string | null;
    registration_notes: string | null;
    verification_decision: VerificationDecision;
  };
  productCount: number;
  rules: RuleResult[];
  ruleSummary: { canApprove: boolean; text: string };
  selfieSubmitted: boolean;
  evidence: EvidenceItem[];
}

type ActionStatus = 'approved' | 'rejected' | 'suspended';
type Message = { tone: 'success' | 'error'; text: string };

const RULE_MARK = { pass: Check, review: CircleHelp, fail: X } as const;
const RULE_LABEL = { pass: 'Passed', review: 'Needs review', fail: 'Attention' } as const;
const RULE_STYLE = {
  pass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  review: 'border-ochre-300 bg-ochre-50 text-ochre-900',
  fail: 'border-crimson-200 bg-crimson-50 text-crimson-800',
} as const;

const statusStyles: Record<string, string> = {
  pending: 'border-ochre-300 bg-ochre-50 text-ochre-900',
  approved: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  rejected: 'border-crimson-200 bg-crimson-50 text-crimson-800',
  suspended: 'border-abaca-300 bg-ecru text-charcoal-800',
};

const fieldClass = 'input w-full rounded-xl';
const actionBaseClass =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 sm:text-sm';

function formatDateOnly(value: string | null): string {
  if (!value) return '—';

  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;

  const numeric = value.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (numeric) {
    const first = Number(numeric[1]);
    const second = Number(numeric[2]);
    const year = Number(numeric[3]);
    const day = first > 12 ? first : second > 12 ? second : first;
    const month = first > 12 ? second : second > 12 ? first : second;
    return `${year.toString().padStart(4, '0')}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
  }

  return value;
}

function displayStatus(status: string): string {
  return status.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function ArtisanReviewClient({
  artisan,
  productCount,
  rules,
  ruleSummary,
  selfieSubmitted,
  evidence,
}: Props) {
  const router = useRouter();
  const [form, setForm] = useState(artisan);
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [confirmDecision, setConfirmDecision] = useState<'rejected' | 'suspended' | 'delete' | null>(null);
  const [zoomKey, setZoomKey] = useState<string | null>(null);

  const previewableEvidence = useMemo(
    () => evidence.filter((item) => form.application_submitted && item.submitted && Boolean(item.url)),
    [evidence, form.application_submitted]
  );

  const zoomIndex = zoomKey ? previewableEvidence.findIndex((item) => item.key === zoomKey) : -1;
  const zoom = zoomIndex >= 0 ? previewableEvidence[zoomIndex] : null;

  useEffect(() => {
    setForm(artisan);
    setZoomKey(null);
    setConfirmDecision(null);
  }, [artisan]);

  useEffect(() => {
    if (!zoom) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setZoomKey(null);
      if (previewableEvidence.length > 1 && event.key === 'ArrowRight') {
        setZoomKey(previewableEvidence[(zoomIndex + 1) % previewableEvidence.length].key);
      }
      if (previewableEvidence.length > 1 && event.key === 'ArrowLeft') {
        setZoomKey(
          previewableEvidence[(zoomIndex - 1 + previewableEvidence.length) % previewableEvidence.length].key
        );
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [previewableEvidence, zoom, zoomIndex]);

  async function save() {
    if (newPassword.length > 0 && newPassword.length < 8) {
      setMessage({ tone: 'error', text: 'Password must be at least 8 characters.' });
      return;
    }

    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch('/api/admin/artisans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update',
          id: artisan.id,
          name: form.name,
          phone: form.phone,
          location: form.location,
          craft_type: form.craft_type,
          business_name: form.business_name,
          bio: form.bio,
          ...(newPassword.length > 0 ? { password: newPassword } : {}),
        }),
      });
      const data = await res.json() as { status?: string; message?: string };
      if (!res.ok || data.status !== 'success') {
        throw new Error(data.message ?? 'Could not save profile changes.');
      }
      const passwordUpdated = newPassword.length > 0;
      setNewPassword('');
      setShowPassword(false);
      setMessage({
        tone: 'success',
        text: passwordUpdated ? 'Profile changes and password saved.' : 'Profile changes saved.',
      });
      router.refresh();
    } catch (error: unknown) {
      setMessage({
        tone: 'error',
        text: error instanceof Error ? error.message : 'Could not save profile changes. Please try again.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function setStatus(status: ActionStatus) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch('/api/admin/artisan-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          artisan_id: artisan.id,
          status,
          rule_snapshot: rules.map((rule) => `${rule.id}:${rule.status}`).join(','),
        }),
      });
      const data = await res.json() as { status?: string; message?: string };
      if (!res.ok || data.status !== 'success') {
        throw new Error(data.message ?? `Could not ${status} this artisan.`);
      }

      setForm((current) => ({ ...current, status }));
      setConfirmDecision(null);
      setMessage({ tone: 'success', text: `Application status updated to ${displayStatus(status)}.` });
      router.refresh();
    } catch (error: unknown) {
      setMessage({
        tone: 'error',
        text: error instanceof Error ? error.message : 'Could not update the application status. Please try again.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch('/api/admin/artisans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_application', id: artisan.id }),
      });
      const data = await res.json() as { status?: string; message?: string; warning?: string; notification?: boolean; audit?: boolean };
      if (!res.ok || data.status !== 'success') {
        throw new Error(data.message ?? 'Could not delete the verification application.');
      }
      setForm((current) => ({
        ...current,
        craft_type: null,
        business_name: null,
        status: 'pending',
        application_submitted: false,
        id_number: null,
        id_type: null,
        dob: null,
        id_expiry_date: null,
        id_expiry_checked: false,
        has_id_docs: false,
        indigenous_affiliation: null,
        face_matched: null,
        face_confidence: null,
        duplicate_face_match: null,
        liveness_status: null,
        liveness_challenges: [],
        liveness_verified_at: null,
        registration_notes: null,
        verification_decision: 'manual_review',
      }));
      setZoomKey(null);
      setConfirmDecision(null);
      const warnings = [
        data.warning,
        data.notification === false ? 'The artisan could not be notified.' : null,
        data.audit === false ? 'The admin activity log could not be saved.' : null,
      ].filter((warning): warning is string => Boolean(warning));
      setMessage({
        tone: warnings.length > 0 ? 'error' : 'success',
        text: `Verification data deleted. The artisan account remains active and can submit verification again.${warnings.length > 0 ? ` ${warnings.join(' ')}` : ' The artisan was notified.'}`,
      });
      router.refresh();
    } catch (error: unknown) {
      setMessage({
        tone: 'error',
        text: error instanceof Error ? error.message : 'Unable to delete the verification application. Please try again.',
      });
    } finally {
      setBusy(false);
    }
  }

  const statusTone = statusStyles[form.status] ?? statusStyles.pending;
  const passedCount = rules.filter((r) => r.status === 'pass').length;
  const livenessLabel = form.liveness_status === 'passed'
    ? 'Passed'
    : 'Manual review';
  const faceLabel = form.face_matched === true
    ? `Match (${Math.round((form.face_confidence ?? 0) * 100)}%)`
    : form.face_matched === false
      ? 'Below threshold'
      : 'Manual review';
  const duplicateFaceLabel = form.duplicate_face_match === false
    ? 'No duplicate found'
    : form.duplicate_face_match === true
      ? 'Possible duplicate'
      : 'Not checked';
  const selfieStatus = !form.application_submitted || !selfieSubmitted
    ? 'No selfie recorded'
    : form.face_matched === true
      ? 'Face matched ID'
      : form.face_matched === false
        ? 'Face mismatch — review'
        : form.liveness_status === 'passed'
          ? 'Liveness passed'
          : 'Manual review needed';
  const challenges = form.liveness_challenges.map((challenge) => (
    challenge === 'blink_twice' ? 'Blink twice' : challenge === 'turn_both_sides' ? 'Turn both ways' : challenge
  )).join(', ');

  const reviewFields: Array<{
    label: string;
    value: string;
    icon: typeof FileText;
    mono?: boolean;
    tone?: 'ok' | 'warn' | 'bad';
  }> = [
    { label: 'ID type', value: form.id_type ?? '—', icon: FileText },
    { label: 'ID number', value: form.id_number ?? '—', icon: BadgeCheck, mono: true },
    {
      label: 'ID expiry',
      value: form.id_expiry_date
        ? formatDateOnly(form.id_expiry_date)
        : form.id_expiry_checked ? 'No expiry on ID' : 'Manual check needed',
      icon: CalendarDays,
    },
    { label: 'Date of birth', value: formatDateOnly(form.dob), icon: CalendarDays },
    { label: 'Indigenous affiliation', value: form.indigenous_affiliation ?? '—', icon: UserRound },
    {
      label: 'Liveness check',
      value: livenessLabel,
      icon: ClipboardCheck,
      tone: form.liveness_status === 'passed' ? 'ok' : 'warn',
    },
    {
      label: 'Face-to-ID match',
      value: faceLabel,
      icon: BadgeCheck,
      tone: form.face_matched === true ? 'ok' : form.face_matched === false ? 'bad' : 'warn',
    },
    {
      label: 'Duplicate face check',
      value: duplicateFaceLabel,
      icon: ShieldAlert,
      tone: form.duplicate_face_match === true ? 'bad' : form.duplicate_face_match === false ? 'ok' : undefined,
    },
    { label: 'Liveness challenges', value: challenges || '—', icon: ClipboardCheck },
    ...(form.liveness_verified_at
      ? [{ label: 'Verified on', value: formatDateOnly(form.liveness_verified_at), icon: CalendarDays }]
      : []),
    { label: 'Products listed', value: String(productCount), icon: Package },
  ];

  const submittedEvidenceCount = form.application_submitted
    ? evidence.filter((item) => item.submitted).length
    : 0;

  return (
    <>
      {busy && <LogoLoadingOverlay message="Processing request…" />}

      {message && (
        <div
          role={message.tone === 'error' ? 'alert' : 'status'}
          className={`flex items-start gap-3 rounded-2xl border px-4 py-3.5 text-sm font-medium shadow-2xs ${
            message.tone === 'error'
              ? 'border-crimson-200 bg-crimson-50 text-crimson-900'
              : 'border-emerald-200 bg-emerald-50 text-emerald-900'
          }`}
        >
          {message.tone === 'error'
            ? <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
            : <CheckCircle2 size={18} className="mt-0.5 shrink-0" aria-hidden="true" />}
          <p className="flex-1">{message.text}</p>
          <button
            type="button"
            onClick={() => setMessage(null)}
            aria-label="Dismiss message"
            className="rounded-lg p-1 hover:bg-black/5"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* TOP DECISION & QUICK SUMMARY BAR */}
      <section
        aria-label="Application decision"
        className="rounded-2xl border border-abaca-200 bg-white p-4 shadow-xs sm:p-5"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ochre-50 text-ochre-800">
              <ShieldCheck size={20} aria-hidden="true" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-serif text-base font-bold text-charcoal-900 sm:text-lg">
                  Verification Decision
                </h2>
                <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${statusTone}`}>
                  {form.application_submitted ? displayStatus(form.status) : 'Not Submitted'}
                </span>
                {form.application_submitted && (
                  <span className="rounded-full bg-canvas px-2.5 py-0.5 text-xs font-semibold tabular-nums text-charcoal-700 border border-abaca-200">
                    {passedCount} / {rules.length} checks passed
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs leading-5 text-charcoal-600 sm:text-sm">
                {form.application_submitted
                  ? ruleSummary.text
                  : 'This artisan has not submitted verification documents yet. Approval and rejection become available once they apply.'}
              </p>
            </div>
          </div>

          {form.application_submitted && (
            <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
              {form.status !== 'approved' && (
                <button
                  type="button"
                  className={`${actionBaseClass} bg-emerald-700 text-white shadow-2xs hover:bg-emerald-800 focus-visible:outline-emerald-700`}
                  disabled={busy}
                  onClick={() => void setStatus('approved')}
                >
                  <CheckCircle2 size={16} aria-hidden="true" />
                  Approve Artisan
                </button>
              )}

              {form.status !== 'suspended' && (
                confirmDecision === 'suspended' ? (
                  <div className="flex items-center gap-1.5 rounded-xl border border-abaca-300 bg-canvas p-1">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void setStatus('suspended')}
                      className={`${actionBaseClass} bg-charcoal-900 text-white hover:bg-charcoal-800`}
                    >
                      Confirm Suspend
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmDecision(null)}
                      className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-charcoal-700 hover:bg-white"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className={`${actionBaseClass} border border-abaca-300 bg-white text-charcoal-800 hover:bg-canvas focus-visible:outline-ochre-700`}
                    disabled={busy}
                    onClick={() => setConfirmDecision('suspended')}
                  >
                    Suspend
                  </button>
                )
              )}

              {form.status !== 'rejected' && (
                confirmDecision === 'rejected' ? (
                  <div className="flex items-center gap-1.5 rounded-xl border border-crimson-200 bg-crimson-50 p-1">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void setStatus('rejected')}
                      className={`${actionBaseClass} bg-crimson-700 text-white hover:bg-crimson-800`}
                    >
                      Confirm Reject
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmDecision(null)}
                      className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-charcoal-700 hover:bg-white"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className={`${actionBaseClass} border border-crimson-200 bg-white text-crimson-700 hover:bg-crimson-50 focus-visible:outline-crimson-700`}
                    disabled={busy}
                    onClick={() => setConfirmDecision('rejected')}
                  >
                    Reject
                  </button>
                )
              )}
            </div>
          )}
        </div>
      </section>

      {/* MAIN TWO-COLUMN REVIEW WORKSPACE */}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.02fr)_minmax(360px,0.98fr)]">
        {/* LEFT COLUMN: EVIDENCE & VERIFICATION CHECKS */}
        <div className="space-y-6">
          {/* Submitted Evidence */}
          <section className="rounded-2xl border border-abaca-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ochre-50 text-ochre-800">
                  <FileImage size={19} aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-serif text-lg font-bold text-charcoal-900">
                    Submitted evidence
                  </h2>
                  <p className="mt-0.5 text-xs leading-5 text-charcoal-600">
                    Click any photo to inspect closely. Links expire after 5 minutes for privacy.
                  </p>
                </div>
              </div>
              <span className="rounded-full border border-abaca-200 bg-canvas px-2.5 py-1 text-xs font-bold tabular-nums text-charcoal-800">
                {submittedEvidenceCount} file{submittedEvidenceCount === 1 ? '' : 's'}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <article className="overflow-hidden rounded-xl border border-abaca-200 bg-canvas/60">
                <div className="flex min-h-9 items-center justify-between border-b border-abaca-100 bg-white px-3 py-1.5">
                  <p className="truncate text-xs font-bold text-charcoal-800">Live selfie</p>
                  <span className="text-[10px] font-semibold text-ochre-800">Private</span>
                </div>
                <div className="flex h-28 flex-col items-center justify-center gap-1.5 px-2 text-center">
                  <Fingerprint size={22} className="text-ochre-700" aria-hidden="true" />
                  <span className="text-[11px] font-semibold leading-tight text-charcoal-800">
                    {selfieStatus}
                  </span>
                  <span className="text-[10px] text-charcoal-500">Status only</span>
                </div>
              </article>

              {evidence.map((item) => {
                const submitted = form.application_submitted && item.submitted;
                const url = submitted ? item.url : null;
                return (
                  <article
                    key={item.key}
                    className="overflow-hidden rounded-xl border border-abaca-200 bg-canvas/60"
                  >
                    <div className="flex min-h-9 items-center border-b border-abaca-100 bg-white px-3 py-1.5">
                      <p className="truncate text-xs font-bold text-charcoal-800">{item.label}</p>
                    </div>
                    {url ? (
                      <button
                        type="button"
                        onClick={() => setZoomKey(item.key)}
                        aria-label={`Open ${item.label} preview`}
                        className="group relative block h-28 w-full overflow-hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-crimson-700"
                      >
                        <img
                          src={url}
                          alt={item.label}
                          className="h-full w-full object-cover transition duration-200 group-hover:scale-105"
                        />
                        <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-lg bg-charcoal-950/75 px-2 py-1 text-[10px] font-semibold text-white backdrop-blur-xs transition group-hover:bg-charcoal-950">
                          <Eye size={12} aria-hidden="true" />
                          View
                        </span>
                      </button>
                    ) : (
                      <div className="flex h-28 flex-col items-center justify-center gap-1.5 px-2 text-center">
                        {submitted && item.urlError ? (
                          <>
                            <ImageOff size={20} className="text-ochre-700" aria-hidden="true" />
                            <span className="text-[11px] font-medium text-ochre-900">
                              Preview unavailable
                            </span>
                          </>
                        ) : submitted ? (
                          <>
                            <FileText size={20} className="text-charcoal-400" aria-hidden="true" />
                            <span className="text-[11px] text-charcoal-500">
                              File could not open
                            </span>
                          </>
                        ) : (
                          <>
                            <ImageOff size={20} className="text-abaca-300" aria-hidden="true" />
                            <span className="text-[11px] text-charcoal-500">Not submitted</span>
                          </>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>

          {/* Automated Verification Checklist */}
          {form.application_submitted && (
            <section className="rounded-2xl border border-abaca-200 bg-white p-5 shadow-xs sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ochre-50 text-ochre-800">
                    <ClipboardCheck size={19} aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="font-serif text-lg font-bold text-charcoal-900">
                      Verification checklist
                    </h2>
                    <p className="mt-0.5 text-xs leading-5 text-charcoal-600">
                      Automated rule checks for identity and craft legitimacy.
                    </p>
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
                    form.verification_decision === 'auto_approved'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-ochre-300 bg-ochre-50 text-ochre-900'
                  }`}
                >
                  {form.verification_decision === 'auto_approved' ? (
                    <CheckCircle2 size={14} aria-hidden="true" />
                  ) : (
                    <CircleHelp size={14} aria-hidden="true" />
                  )}
                  {form.verification_decision === 'auto_approved'
                    ? 'Auto-approved'
                    : 'Manual review'}
                </span>
              </div>

              <ul className="mt-4 space-y-2.5">
                {rules.map((rule) => {
                  const Mark = RULE_MARK[rule.status];
                  return (
                    <li
                      key={rule.id}
                      className="flex items-start gap-3 rounded-xl border border-abaca-100 bg-canvas/50 p-3"
                    >
                      <span
                        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${RULE_STYLE[rule.status]}`}
                      >
                        <Mark size={13} strokeWidth={2.5} aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-bold text-charcoal-900">{rule.label}</p>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${RULE_STYLE[rule.status]}`}
                          >
                            {RULE_LABEL[rule.status]}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs leading-5 text-charcoal-600">{rule.detail}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* Extracted Identity & Verification Snapshot */}
          <section className="overflow-hidden rounded-2xl border border-abaca-200 bg-white shadow-xs">
            <div className="flex items-center justify-between gap-3 border-b border-abaca-100 bg-canvas/60 px-5 py-4 sm:px-6">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-ochre-50 text-ochre-800">
                  <BadgeCheck size={19} aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-serif text-lg font-bold text-charcoal-900">
                    Identity & verification data
                  </h2>
                  <p className="text-xs text-charcoal-500">
                    Details extracted from the submitted ID and liveness check.
                  </p>
                </div>
              </div>
            </div>

            <dl className="grid gap-px bg-abaca-100 sm:grid-cols-2">
              {reviewFields.map(({ label, value, icon: Icon, mono, tone }) => (
                <div key={label} className="min-w-0 bg-white px-4 py-3">
                  <dt className="flex items-center gap-1.5 text-xs font-medium text-charcoal-500">
                    <Icon size={13} className="text-ochre-700" aria-hidden="true" />
                    {label}
                  </dt>
                  <dd
                    className={`mt-1 break-words text-sm font-semibold ${
                      mono ? 'font-mono' : ''
                    } ${
                      tone === 'ok'
                        ? 'text-emerald-700'
                        : tone === 'bad'
                          ? 'text-crimson-700'
                          : tone === 'warn'
                            ? 'text-ochre-800'
                            : 'text-charcoal-900'
                    }`}
                  >
                    {value}
                  </dd>
                </div>
              ))}
            </dl>

            {form.registration_notes && (
              <div className="m-4 rounded-xl border border-abaca-200 bg-canvas p-3.5 sm:m-5">
                <p className="text-xs font-bold text-charcoal-700">Registration notes</p>
                <p className="mt-1 whitespace-pre-wrap text-sm leading-5 text-charcoal-700">
                  {form.registration_notes}
                </p>
              </div>
            )}
          </section>
        </div>

        {/* RIGHT COLUMN: PROFILE EDITOR & RESET VERIFICATION */}
        <div className="space-y-6">
          <section className="overflow-hidden rounded-2xl border border-abaca-200 bg-white shadow-xs">
            <div className="border-b border-abaca-100 bg-canvas/60 px-5 py-4 sm:px-6">
              <div className="flex items-center gap-3">
                {form.profile_picture ? (
                  <img
                    src={form.profile_picture}
                    alt={`${form.name}'s profile`}
                    className="h-11 w-11 shrink-0 rounded-full border-2 border-ochre-300 bg-ecru object-cover"
                  />
                ) : (
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-ochre-100 text-ochre-900">
                    <UserRound size={20} aria-hidden="true" />
                  </span>
                )}
                <div>
                  <h2 className="font-serif text-lg font-bold text-charcoal-900">
                    Edit artisan account & profile
                  </h2>
                  <p className="mt-0.5 text-xs text-charcoal-600">
                    Update contact details, business info, or set a new password.
                  </p>
                </div>
              </div>
            </div>

            <form
              onSubmit={(event) => {
                event.preventDefault();
                void save();
              }}
              className="space-y-5 p-5 sm:p-6"
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="artisan-review-name" className="mb-1.5 block text-xs font-bold text-charcoal-800">
                    Full name
                  </label>
                  <input
                    id="artisan-review-name"
                    className={fieldClass}
                    required
                    value={form.name}
                    onChange={(event) => setForm({ ...form, name: event.target.value })}
                  />
                </div>
                <div>
                  <label htmlFor="artisan-review-email" className="mb-1.5 block text-xs font-bold text-charcoal-800">
                    Email address
                  </label>
                  <input
                    id="artisan-review-email"
                    type="email"
                    className={`${fieldClass} cursor-not-allowed bg-canvas text-charcoal-500`}
                    value={form.email}
                    disabled
                  />
                </div>
                <div>
                  <label htmlFor="artisan-review-phone" className="mb-1.5 block text-xs font-bold text-charcoal-800">
                    Phone number
                  </label>
                  <input
                    id="artisan-review-phone"
                    type="tel"
                    className={fieldClass}
                    value={form.phone ?? ''}
                    onChange={(event) => setForm({ ...form, phone: event.target.value })}
                  />
                </div>
                <div>
                  <label htmlFor="artisan-review-craft" className="mb-1.5 block text-xs font-bold text-charcoal-800">
                    Craft specialization
                  </label>
                  <input
                    id="artisan-review-craft"
                    className={fieldClass}
                    value={form.craft_type ?? ''}
                    onChange={(event) => setForm({ ...form, craft_type: event.target.value })}
                  />
                </div>
                <div>
                  <label htmlFor="artisan-review-business" className="mb-1.5 block text-xs font-bold text-charcoal-800">
                    Business / studio name
                  </label>
                  <input
                    id="artisan-review-business"
                    className={fieldClass}
                    value={form.business_name ?? ''}
                    onChange={(event) => setForm({ ...form, business_name: event.target.value })}
                  />
                </div>
                <div>
                  <label htmlFor="artisan-review-location" className="mb-1.5 block text-xs font-bold text-charcoal-800">
                    Location
                  </label>
                  <input
                    id="artisan-review-location"
                    className={fieldClass}
                    value={form.location ?? ''}
                    onChange={(event) => setForm({ ...form, location: event.target.value })}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="artisan-review-bio" className="mb-1.5 block text-xs font-bold text-charcoal-800">
                  Artisan bio / story
                </label>
                <textarea
                  id="artisan-review-bio"
                  className={`${fieldClass} min-h-24 resize-y`}
                  value={form.bio ?? ''}
                  onChange={(event) => setForm({ ...form, bio: event.target.value })}
                />
              </div>

              <div className="rounded-xl border border-abaca-200 bg-canvas/60 p-4">
                <label
                  htmlFor="artisan-review-password"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-charcoal-800"
                >
                  <KeyRound size={14} className="text-ochre-800" aria-hidden="true" />
                  <span>
                    New password <span className="font-normal text-charcoal-500">(optional)</span>
                  </span>
                </label>
                <div className="relative">
                  <input
                    id="artisan-review-password"
                    type={showPassword ? 'text' : 'password'}
                    minLength={8}
                    maxLength={128}
                    autoComplete="new-password"
                    placeholder="Leave blank to keep current password"
                    className={`${fieldClass} pr-11`}
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-charcoal-500 transition hover:bg-canvas hover:text-charcoal-900"
                  >
                    {showPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                  </button>
                </div>
                <p className="mt-1.5 text-[11px] text-charcoal-500">
                  Minimum 8 characters. Leave empty to keep the artisan’s current password.
                </p>
              </div>

              <div className="flex flex-col gap-3 border-t border-abaca-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-charcoal-500">
                  Updates take effect immediately on the artisan’s profile.
                </p>
                <button
                  type="submit"
                  className={`${actionBaseClass} bg-crimson-700 text-white shadow-2xs hover:bg-crimson-800 focus-visible:outline-crimson-700`}
                  disabled={busy}
                >
                  <Check size={16} aria-hidden="true" />
                  {busy ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </form>
          </section>

          {/* Verification Reset / Danger Zone */}
          {form.application_submitted && (
            <section className="rounded-2xl border border-crimson-200 bg-crimson-50/40 p-5 shadow-xs">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-sm font-bold text-crimson-900">
                    Reset verification application
                  </h2>
                  <p className="mt-0.5 text-xs leading-5 text-crimson-800/80">
                    Removes submitted ID documents and verification data so the artisan can re-apply. Their account stays active.
                  </p>
                </div>

                {confirmDecision === 'delete' ? (
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void remove()}
                      className={`${actionBaseClass} bg-crimson-700 text-white hover:bg-crimson-800`}
                    >
                      Confirm Reset
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmDecision(null)}
                      className={`${actionBaseClass} border border-abaca-300 bg-white text-charcoal-800 hover:bg-canvas`}
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className={`${actionBaseClass} shrink-0 border border-crimson-300 bg-white text-crimson-700 hover:bg-crimson-50 focus-visible:outline-crimson-700`}
                    disabled={busy}
                    onClick={() => setConfirmDecision('delete')}
                  >
                    <Trash2 size={15} aria-hidden="true" />
                    Delete verification
                  </button>
                )}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* LIGHTBOX WITH NEXT / PREV NAVIGATION */}
      {zoom && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal-950/80 p-4 backdrop-blur-sm"
          onClick={() => setZoomKey(null)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label={`${zoom.label} preview`}
            className="max-h-full w-full max-w-4xl overflow-auto rounded-2xl border border-white/15 bg-white p-3 shadow-2xl sm:p-5"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <h2 className="font-serif text-lg font-bold text-charcoal-900">{zoom.label}</h2>
                {previewableEvidence.length > 1 && (
                  <span className="rounded-full bg-canvas px-2.5 py-0.5 text-xs font-semibold tabular-nums text-charcoal-600 border border-abaca-200">
                    {zoomIndex + 1} / {previewableEvidence.length}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setZoomKey(null)}
                aria-label="Close preview"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-charcoal-600 transition hover:bg-canvas hover:text-charcoal-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ochre-700"
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>

            <div className="relative flex items-center justify-center rounded-xl bg-charcoal-950/5 p-2">
              <img
                src={zoom.url ?? ''}
                alt={zoom.label}
                className="mx-auto max-h-[70vh] rounded-xl object-contain"
              />
              {previewableEvidence.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setZoomKey(
                        previewableEvidence[
                          (zoomIndex - 1 + previewableEvidence.length) % previewableEvidence.length
                        ].key
                      )
                    }
                    aria-label="Previous evidence"
                    className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-abaca-200 bg-white/95 text-charcoal-900 shadow-md transition hover:bg-white"
                  >
                    <ChevronLeft size={20} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setZoomKey(
                        previewableEvidence[(zoomIndex + 1) % previewableEvidence.length].key
                      )
                    }
                    aria-label="Next evidence"
                    className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-abaca-200 bg-white/95 text-charcoal-900 shadow-md transition hover:bg-white"
                  >
                    <ChevronRight size={20} aria-hidden="true" />
                  </button>
                </>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
