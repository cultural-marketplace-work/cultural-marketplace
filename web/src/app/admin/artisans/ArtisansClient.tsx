'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  MapPin,
  Package,
  Search,
  ShieldAlert,
  UserCheck,
  UserRound,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';

type ArtisanStatus = 'pending' | 'approved' | 'rejected' | 'suspended';
type ArtisanDisplayStatus = ArtisanStatus | 'not_submitted';
type FilterStatus = 'all' | ArtisanDisplayStatus;

interface ArtisanRow {
  id: number;
  name: string;
  email: string;
  craft_type: string | null;
  location: string | null;
  profile_picture: string | null;
  verification_status: ArtisanStatus;
  application_submitted: boolean;
  productCount: number;
}

interface ArtisanSectionProps {
  title: string;
  description: string;
  count: number;
  icon: LucideIcon;
  children: React.ReactNode;
}

const statusStyles: Record<ArtisanDisplayStatus, string> = {
  pending: 'border-ochre-300 bg-ochre-50 text-ochre-900',
  approved: 'border-ochre-400 bg-ochre-100 text-ochre-950',
  rejected: 'border-crimson-200 bg-crimson-50 text-crimson-700',
  suspended: 'border-abaca-300 bg-ecru text-charcoal-800',
  not_submitted: 'border-abaca-200 bg-canvas text-abaca-700',
};

function getStatus(artisan: ArtisanRow): ArtisanDisplayStatus {
  return artisan.application_submitted ? artisan.verification_status : 'not_submitted';
}

function getStatusLabel(status: ArtisanDisplayStatus): string {
  const labels: Record<ArtisanDisplayStatus, string> = {
    pending: 'Pending Review',
    approved: 'Approved',
    rejected: 'Rejected',
    suspended: 'Suspended',
    not_submitted: 'Unverified',
  };
  return labels[status];
}

function ArtisanSection({
  title,
  description,
  count,
  icon: Icon,
  children,
}: ArtisanSectionProps) {
  return (
    <section className="overflow-hidden rounded-2xl border border-abaca-200 bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-abaca-100 bg-canvas/60 px-5 py-4 sm:px-6">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-ochre-200 bg-ochre-50 text-ochre-800">
            <Icon size={19} strokeWidth={1.8} aria-hidden="true" />
          </span>

          <div className="min-w-0">
            <h2 className="font-serif text-lg font-bold text-charcoal-900">{title}</h2>
            <p className="mt-0.5 text-xs text-abaca-700 sm:text-sm">{description}</p>
          </div>
        </div>

        <span className="inline-flex min-w-9 items-center justify-center rounded-full border border-abaca-200 bg-white px-3 py-1 font-sans text-xs font-bold tabular-nums text-charcoal-900">
          {count}
        </span>
      </div>

      <div className="divide-y divide-abaca-100">{children}</div>
    </section>
  );
}

function ArtisanCard({
  artisan,
  busy,
  actions,
}: {
  artisan: ArtisanRow;
  busy: boolean;
  actions: React.ReactNode;
}) {
  const status = getStatus(artisan);
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <article
      aria-busy={busy}
      className="flex flex-col gap-4 px-5 py-4 transition-colors hover:bg-canvas/70 sm:flex-row sm:items-center sm:justify-between sm:px-6"
    >
      <div className="flex min-w-0 items-start gap-3.5">
        {artisan.profile_picture && !imgFailed ? (
          <img
            src={artisan.profile_picture}
            alt={`${artisan.name}'s profile`}
            onError={() => setImgFailed(true)}
            className="h-11 w-11 shrink-0 rounded-full border-2 border-ochre-300 bg-ecru object-cover"
          />
        ) : (
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-ochre-300 bg-ecru font-serif text-base font-bold text-crimson-700">
            {artisan.name.trim().charAt(0).toUpperCase() || (
              <UserRound size={18} aria-hidden="true" />
            )}
          </span>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/admin/artisans/${artisan.id}`}
              className="break-words text-sm font-bold text-charcoal-900 underline-offset-4 hover:text-crimson-700 hover:underline sm:text-base"
            >
              {artisan.name}
            </Link>

            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusStyles[status]}`}
            >
              {status === 'approved' && <CheckCircle2 size={11} aria-hidden="true" />}
              {status === 'pending' && <Clock3 size={11} aria-hidden="true" />}
              {(status === 'rejected' || status === 'suspended') && (
                <ShieldAlert size={11} aria-hidden="true" />
              )}
              <span>{getStatusLabel(status)}</span>
            </span>
          </div>

          <p className="mt-0.5 break-all text-xs text-charcoal-500">{artisan.email}</p>

          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-abaca-700">
            <span>
              <strong className="text-charcoal-800">Craft:</strong>{' '}
              {artisan.craft_type || 'Not specified'}
            </span>

            <span className="inline-flex items-center gap-1">
              <MapPin size={12} className="text-ochre-700" aria-hidden="true" />
              <span>{artisan.location || 'Location not specified'}</span>
            </span>

            <span className="inline-flex items-center gap-1 font-sans tabular-nums">
              <Package size={12} className="text-ochre-700" aria-hidden="true" />
              <span>
                {artisan.productCount} {artisan.productCount === 1 ? 'product' : 'products'}
              </span>
            </span>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 sm:justify-end">{actions}</div>
    </article>
  );
}

export default function ArtisansClient({
  initial,
  initialFilter = 'all',
}: {
  initial: ArtisanRow[];
  initialFilter?: FilterStatus;
}) {
  const router = useRouter();

  const [artisans, setArtisans] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    id: number;
    status: 'rejected' | 'suspended';
  } | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterStatus>(initialFilter);

  const counts = useMemo(
    () => ({
      all: artisans.length,
      not_submitted: artisans.filter((a) => !a.application_submitted).length,
      pending: artisans.filter(
        (a) => a.application_submitted && a.verification_status === 'pending'
      ).length,
      approved: artisans.filter((a) => a.verification_status === 'approved').length,
      rejected: artisans.filter(
        (a) => a.application_submitted && a.verification_status === 'rejected'
      ).length,
      suspended: artisans.filter(
        (a) => a.application_submitted && a.verification_status === 'suspended'
      ).length,
      restricted: artisans.filter(
        (a) =>
          a.application_submitted &&
          (a.verification_status === 'rejected' || a.verification_status === 'suspended')
      ).length,
    }),
    [artisans]
  );

  const filteredGroups = useMemo(() => {
    const term = search.trim().toLowerCase();

    const matches = artisans.filter((artisan) => {
      const matchesSearch =
        !term ||
        [artisan.name, artisan.email, artisan.craft_type ?? '', artisan.location ?? ''].some(
          (value) => value.toLowerCase().includes(term)
        );

      const matchesStatus = filter === 'all' || getStatus(artisan) === filter;

      return matchesSearch && matchesStatus;
    });

    return {
      registered: matches.filter((a) => !a.application_submitted),
      pending: matches.filter(
        (a) => a.application_submitted && a.verification_status === 'pending'
      ),
      approved: matches.filter((a) => a.verification_status === 'approved'),
      other: matches.filter(
        (a) =>
          a.application_submitted &&
          (a.verification_status === 'rejected' || a.verification_status === 'suspended')
      ),
    };
  }, [artisans, search, filter]);

  const filteredCount = Object.values(filteredGroups).reduce(
    (total, group) => total + group.length,
    0
  );

  async function setStatus(id: number, status: ArtisanStatus, artisanName: string) {
    setBusy(true);
    setBusyId(id);
    setFeedback(null);

    try {
      const res = await fetch('/api/admin/artisan-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ artisan_id: id, status }),
      });

      const data = await res.json();

      if (!res.ok || data.status !== 'success') {
        setFeedback({
          type: 'error',
          text: data.message ?? 'Unable to update artisan status.',
        });
        return;
      }

      setArtisans((current) =>
        current.map((artisan) =>
          artisan.id === id ? { ...artisan, verification_status: status } : artisan
        )
      );
      setConfirmAction(null);
      setFeedback({
        type: 'success',
        text: `${artisanName} updated to "${getStatusLabel(status)}".`,
      });
      router.refresh();
    } catch {
      setFeedback({
        type: 'error',
        text: 'Unable to update artisan status. Check your connection and try again.',
      });
    } finally {
      setBusy(false);
      setBusyId(null);
    }
  }

  const profileLinkClass =
    'inline-flex min-h-9 items-center justify-center rounded-xl border border-abaca-300 bg-white px-3.5 py-2 text-xs font-bold text-charcoal-800 transition hover:border-ochre-500 hover:bg-ochre-50';

  const actionClass =
    'inline-flex min-h-9 items-center justify-center rounded-xl px-3.5 py-2 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-50';

  return (
    <div className="mt-6 min-w-0 space-y-6 pb-8 font-sans">
      {/* 1. CLICKABLE ACCOUNT OVERVIEW */}
      <section aria-label="Artisan account summary" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-serif text-lg font-bold text-charcoal-900">
              Account Overview
            </h2>
            <p className="text-xs text-abaca-700">
              Tap a card below to filter artisans by verification stage.
            </p>
          </div>
          {filter !== 'all' && (
            <button
              type="button"
              onClick={() => setFilter('all')}
              className="text-xs font-bold text-crimson-700 hover:underline"
            >
              Show all artisans
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {[
            {
              key: 'pending' as const,
              label: 'Pending Review',
              value: counts.pending,
              description: 'Awaiting your decision',
              Icon: Clock3,
            },
            {
              key: 'approved' as const,
              label: 'Approved',
              value: counts.approved,
              description: 'Active verified makers',
              Icon: UserCheck,
            },
            {
              key: 'not_submitted' as const,
              label: 'Unverified',
              value: counts.not_submitted,
              description: 'Registered, no KYC yet',
              Icon: UserRound,
            },
            {
              key: 'suspended' as const,
              label: 'Restricted',
              value: counts.restricted,
              description: 'Rejected or suspended',
              Icon: ShieldAlert,
            },
          ].map((item) => {
            const active =
              item.key === 'suspended'
                ? filter === 'suspended' || filter === 'rejected'
                : filter === item.key;
            const Icon = item.Icon;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => setFilter(active ? 'all' : item.key)}
                aria-pressed={active}
                className={`group rounded-2xl border p-4 text-left shadow-xs transition hover:-translate-y-0.5 hover:shadow-md ${
                  active
                    ? 'border-crimson-600 bg-ochre-50/70 ring-2 ring-crimson-500/15'
                    : 'border-abaca-200 bg-white hover:border-ochre-400'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
                      active
                        ? 'bg-crimson-600 text-white'
                        : 'bg-ochre-50 text-ochre-800 group-hover:bg-ochre-100'
                    }`}
                  >
                    <Icon size={17} aria-hidden="true" />
                  </span>
                  <span className="font-sans text-2xl font-bold tabular-nums text-charcoal-900">
                    {item.value}
                  </span>
                </div>

                <p className="mt-3 text-xs font-bold text-charcoal-900">{item.label}</p>
                <p className="mt-0.5 text-[11px] text-abaca-700">{item.description}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. SEARCH & FILTER PILLS */}
      <section className="space-y-3 rounded-2xl border border-abaca-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-serif text-lg font-bold text-charcoal-900">Find Artisans</h2>
            <p className="text-xs text-abaca-700">
              Showing{' '}
              <strong className="font-sans tabular-nums text-charcoal-900">{filteredCount}</strong>{' '}
              of <span className="font-sans tabular-nums">{artisans.length}</span> artisan
              {artisans.length === 1 ? '' : 's'}
            </p>
          </div>

          <div className="relative w-full sm:max-w-sm">
            <Search
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-abaca-700"
              aria-hidden="true"
            />
            <input
              id="artisan-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name, email, craft, or location..."
              aria-label="Search artisans"
              className="w-full rounded-xl border border-abaca-200 bg-canvas py-2.5 pl-10 pr-9 text-xs text-charcoal-900 outline-none transition placeholder:text-abaca-500 focus:border-ochre-600 focus:bg-white"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-abaca-700 hover:text-charcoal-900"
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-abaca-100 pt-3">
          {(
            [
              { key: 'all', label: 'All' },
              { key: 'pending', label: 'Pending Review' },
              { key: 'approved', label: 'Approved' },
              { key: 'not_submitted', label: 'Unverified' },
              { key: 'rejected', label: 'Rejected' },
              { key: 'suspended', label: 'Suspended' },
            ] as const
          ).map((tab) => {
            const active = filter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                  active
                    ? 'border-crimson-600 bg-crimson-600 text-white shadow-xs'
                    : 'border-abaca-200 bg-white text-charcoal-700 hover:border-ochre-400 hover:bg-ochre-50'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 font-sans text-[10px] tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-canvas text-abaca-700'
                  }`}
                >
                  {counts[tab.key]}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* FEEDBACK BANNER */}
      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs font-semibold sm:text-sm ${
            feedback.type === 'success'
              ? 'border-ochre-300 bg-ochre-50 text-ochre-900'
              : 'border-crimson-200 bg-crimson-50 text-crimson-800'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
          )}
          <p className="flex-1">{feedback.text}</p>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss message"
            className="rounded p-0.5 hover:bg-black/5"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* 3. ARTISAN GROUPS */}
      {artisans.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-abaca-300 bg-white px-6 py-12 text-center">
          <Users size={28} className="mx-auto text-ochre-700" aria-hidden="true" />
          <h2 className="mt-3 font-serif text-xl font-bold text-charcoal-900">
            No artisan accounts yet
          </h2>
          <p className="mt-1 text-xs text-charcoal-500 sm:text-sm">
            Artisan accounts will appear here when makers register.
          </p>
        </div>
      ) : filteredCount === 0 ? (
        <div className="rounded-2xl border border-dashed border-abaca-300 bg-white px-6 py-12 text-center">
          <Search size={26} className="mx-auto text-ochre-700" aria-hidden="true" />
          <h2 className="mt-3 font-serif text-xl font-bold text-charcoal-900">
            No artisan accounts match your filters
          </h2>
          <p className="mt-1 text-xs text-charcoal-500 sm:text-sm">
            Try another search term or choose a different verification filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setFilter('all');
            }}
            className={`${profileLinkClass} mt-4`}
          >
            Clear Filters
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {filteredGroups.pending.length > 0 && (
            <ArtisanSection
              title="Pending Applications"
              description="Review the artisan's documents and verification details before deciding."
              count={filteredGroups.pending.length}
              icon={Clock3}
            >
              {filteredGroups.pending.map((artisan) => {
                const isConfirmingReject =
                  confirmAction?.id === artisan.id && confirmAction.status === 'rejected';
                return (
                  <ArtisanCard
                    key={artisan.id}
                    artisan={artisan}
                    busy={busy}
                    actions={
                      <>
                        <Link
                          href={`/admin/artisans/${artisan.id}`}
                          className={profileLinkClass}
                        >
                          Review Profile
                        </Link>

                        <button
                          type="button"
                          className={`${actionClass} bg-crimson-600 text-white hover:bg-crimson-700`}
                          disabled={busy}
                          onClick={() => void setStatus(artisan.id, 'approved', artisan.name)}
                        >
                          {busyId === artisan.id ? 'Updating…' : 'Approve'}
                        </button>

                        {isConfirmingReject ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void setStatus(artisan.id, 'rejected', artisan.name)}
                              className={`${actionClass} bg-crimson-700 text-white hover:bg-crimson-800`}
                            >
                              Confirm Reject
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setConfirmAction(null)}
                              className={profileLinkClass}
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className={`${actionClass} border border-crimson-200 bg-white text-crimson-700 hover:bg-crimson-50`}
                            disabled={busy}
                            onClick={() =>
                              setConfirmAction({ id: artisan.id, status: 'rejected' })
                            }
                          >
                            Reject
                          </button>
                        )}
                      </>
                    }
                  />
                );
              })}
            </ArtisanSection>
          )}

          {filteredGroups.approved.length > 0 && (
            <ArtisanSection
              title="Approved Artisans"
              description="Active artisan accounts with access to marketplace selling and workshop tools."
              count={filteredGroups.approved.length}
              icon={CheckCircle2}
            >
              {filteredGroups.approved.map((artisan) => {
                const isConfirmingSuspend =
                  confirmAction?.id === artisan.id && confirmAction.status === 'suspended';
                return (
                  <ArtisanCard
                    key={artisan.id}
                    artisan={artisan}
                    busy={busy}
                    actions={
                      <>
                        <Link
                          href={`/admin/artisans/${artisan.id}`}
                          className={profileLinkClass}
                        >
                          Manage Profile
                        </Link>

                        {isConfirmingSuspend ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void setStatus(artisan.id, 'suspended', artisan.name)
                              }
                              className={`${actionClass} bg-crimson-700 text-white hover:bg-crimson-800`}
                            >
                              Confirm Suspend
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setConfirmAction(null)}
                              className={profileLinkClass}
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className={`${actionClass} border border-abaca-300 bg-white text-charcoal-800 hover:border-crimson-300 hover:bg-crimson-50 hover:text-crimson-700`}
                            disabled={busy}
                            onClick={() =>
                              setConfirmAction({ id: artisan.id, status: 'suspended' })
                            }
                          >
                            Suspend
                          </button>
                        )}
                      </>
                    }
                  />
                );
              })}
            </ArtisanSection>
          )}

          {filteredGroups.registered.length > 0 && (
            <ArtisanSection
              title="Registered Accounts (Unverified)"
              description="Accounts that have signed up but have not submitted verification documents yet."
              count={filteredGroups.registered.length}
              icon={UserRound}
            >
              {filteredGroups.registered.map((artisan) => (
                <ArtisanCard
                  key={artisan.id}
                  artisan={artisan}
                  busy={busy}
                  actions={
                    <Link
                      href={`/admin/artisans/${artisan.id}`}
                      className={profileLinkClass}
                    >
                      Manage Profile
                    </Link>
                  }
                />
              ))}
            </ArtisanSection>
          )}

          {filteredGroups.other.length > 0 && (
            <ArtisanSection
              title="Rejected & Suspended Artisans"
              description="Accounts requiring restoration before artisan tools become available again."
              count={filteredGroups.other.length}
              icon={ShieldAlert}
            >
              {filteredGroups.other.map((artisan) => (
                <ArtisanCard
                  key={artisan.id}
                  artisan={artisan}
                  busy={busy}
                  actions={
                    <>
                      <Link
                        href={`/admin/artisans/${artisan.id}`}
                        className={profileLinkClass}
                      >
                        Manage Profile
                      </Link>

                      <button
                        type="button"
                        className={`${actionClass} bg-ochre-600 text-white hover:bg-ochre-700`}
                        disabled={busy}
                        onClick={() => void setStatus(artisan.id, 'approved', artisan.name)}
                      >
                        {busyId === artisan.id ? 'Updating…' : 'Restore Access'}
                      </button>
                    </>
                  }
                />
              ))}
            </ArtisanSection>
          )}
        </div>
      )}
    </div>
  );
}
