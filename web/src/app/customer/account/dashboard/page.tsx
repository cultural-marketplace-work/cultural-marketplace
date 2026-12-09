import Link from 'next/link';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import {
  Bell,
  CalendarDays,
  CheckCircle2,
  CircleAlert,
  ClipboardList,
  Clock3,
  CreditCard,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Star,
  Triangle,
  Truck,
  UserRound,
} from 'lucide-react';
import { getSession } from '@/lib/auth';
import DismissibleAttentionSection from './DismissibleAttentionSection';
import {
  listCustomerOrders,
  listCustomerOrderItems,
  listNotifications,
  markNotificationsRead,
  getCart,
  listCustomerBookings,
  getUnreadMessageCount,
  getUser,
} from '@/lib/db';

export const dynamic = 'force-dynamic';

// Keys are order_items.status values.
const STATUS: Record<string, { label: string; cls: string }> = {
  awaiting_payment: {
    label: 'Awaiting GCash payment',
    cls: 'border border-crimson-300 bg-crimson-50 text-crimson-800',
  },
  pending: {
    label: 'Waiting for artisan',
    cls: 'border border-ochre-300 bg-ochre-50 text-ochre-900',
  },
  accepted: {
    label: 'Accepted by artisan',
    cls: 'border border-ochre-300 bg-ochre-100 text-ochre-900',
  },
  processing: {
    label: 'Being prepared',
    cls: 'border border-abaca-300 bg-ecru text-charcoal-900',
  },
  preparing: {
    label: 'Being prepared',
    cls: 'border border-abaca-300 bg-ecru text-charcoal-900',
  },
  shipped: {
    label: 'On the way',
    cls: 'border border-charcoal-800 bg-charcoal-900 text-ochre-300',
  },
  delivered: {
    label: 'Delivered',
    cls: 'border border-ochre-400 bg-ochre-100 text-ochre-950',
  },
  received: {
    label: 'Received',
    cls: 'border border-abaca-300 bg-canvas text-charcoal-800',
  },
  cancelled: {
    label: 'Cancelled',
    cls: 'border border-crimson-200 bg-crimson-50 text-crimson-700',
  },
  rejected: {
    label: 'Declined by artisan',
    cls: 'border border-crimson-200 bg-crimson-50 text-crimson-700',
  },
};

const statusOf = (s: string) =>
  STATUS[s] ?? {
    label: s.replace(/_/g, ' '),
    cls: 'border border-abaca-200 bg-canvas text-charcoal-700',
  };

function notificationIcon(type: string) {
  const normalizedType = type.toLowerCase();
  if (
    normalizedType.includes('booking') ||
    normalizedType.includes('tutorial') ||
    normalizedType.includes('workshop')
  ) {
    return CalendarDays;
  }
  if (normalizedType.includes('payment')) return CreditCard;
  if (normalizedType.includes('message') || normalizedType.includes('chat')) return MessageCircle;
  if (normalizedType.includes('shipment') || normalizedType.includes('ship')) return Truck;
  if (normalizedType.includes('warning')) return CircleAlert;
  if (normalizedType.includes('verification') || normalizedType.includes('moderation')) {
    return ShieldCheck;
  }
  if (normalizedType.includes('review')) return Star;
  if (normalizedType.includes('order')) return Package;
  return Bell;
}

const peso = (n: number) =>
  `₱${Number(n || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function formatPaymentMethod(method: string) {
  switch (method) {
    case 'gcash':
      return 'GCash';
    case 'free':
      return 'Free workshop';
    case 'cash_on_delivery':
      return 'Cash on delivery';
    default:
      return method.replace(/_/g, ' ');
  }
}

const ACTIVE_EXCLUDED = ['delivered', 'received', 'attended', 'no_show', 'cancelled', 'rejected'];
const PREPARING = ['accepted', 'processing', 'preparing'];
const STALE_DAYS = 7;
const TZ = 'Asia/Manila';
const DAY_MS = 86_400_000;

// ---------------------------------------------------------------------------
// Date helpers (rendered in Asia/Manila time)
// ---------------------------------------------------------------------------
const todayKey = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ });

function daysBetweenKeys(fromKey: string, toKey: string): number {
  const [fy, fm, fd] = fromKey.split('-').map(Number);
  const [ty, tm, td] = toKey.split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / DAY_MS);
}

function fmtDate(key: string): string {
  return new Date(`${key}T00:00:00+08:00`).toLocaleDateString('en-PH', {
    weekday: 'short',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: TZ,
  });
}

function fmtTime(t?: string | null): string {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return t;
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}

function relTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hr${hrs > 1 ? 's' : ''} ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days} day${days > 1 ? 's' : ''} ago`;
  return new Date(iso).toLocaleDateString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: TZ,
  });
}

const ageInDays = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / DAY_MS);

function greeting(): string {
  const h = Number(
    new Date().toLocaleString('en-US', { hour: 'numeric', hour12: false, timeZone: TZ })
  );
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

type Attention = { key: string; text: string; cta: string; href: string; cls: string };

const reviewHref = (it: { id: number; order_id: number }) =>
  `/customer/account/orders?order=${it.order_id}&review=${it.id}#item-${it.id}`;

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default async function CustomerDashboard() {
  const session = await getSession();
  if (!session || session.role !== 'customer') {
    redirect('/auth/login?next=/customer/account/dashboard');
  }

  async function markAllRead() {
    'use server';
    const s = await getSession();
    if (!s || s.role !== 'customer') return;
    await markNotificationsRead(s.id, 'customer');
    revalidatePath('/customer/account/dashboard');
  }

  const [orders, allItems, notifications, cart, bookings, user, unreadMessages] = await Promise.all([
    listCustomerOrders(session.id),
    listCustomerOrderItems(session.id, 100),
    listNotifications(session.id, 'customer'),
    getCart(session.id),
    listCustomerBookings(session.id),
    getUser(session.id),
    getUnreadMessageCount(session.id),
  ]);

  const unread = notifications.filter((n) => !n.is_read).length;
  const cartCount = cart.reduce((s, i) => s + i.quantity, 0);
  const displayName = user?.name || session.name;

  // Workshops: upcoming sessions sorted soonest first
  const today = todayKey();
  const upcoming = bookings
    .filter(
      (b) =>
        !['cancelled', 'attended', 'no_show'].includes(b.status) && b.order_status !== 'cancelled'
    )
    .map((b) => {
      const raw = b.selected_session?.date;
      const key = raw && /^\d{4}-\d{2}-\d{2}/.test(raw) ? raw.slice(0, 10) : null;
      return { b, key };
    })
    .filter((x) => !x.key || x.key >= today)
    .sort((a, b) => (a.key ?? '9999-12-31').localeCompare(b.key ?? '9999-12-31'));

  const next = upcoming[0] ?? null;
  const nextBooking = next?.b ?? null;
  const nextDays = next?.key ? daysBetweenKeys(today, next.key) : null;
  const moreUpcoming = Math.max(0, upcoming.length - 1);

  // Orders (physical products / bundles)
  const items = allItems.filter((i) => i.purchase_type !== 'workshop');

  const awaitingPayment = items.filter((i) => i.status === 'awaiting_payment');
  const waitingArtisan = items.filter((i) => i.status === 'pending');
  const preparing = items.filter((i) => PREPARING.includes(i.status));
  const shipped = items.filter((i) => i.status === 'shipped');
  const toReview = items.filter((i) => i.status === 'received' && i.review_rating == null);
  const stale = waitingArtisan.filter((i) => ageInDays(i.created_at) >= STALE_DAYS);
  const inProgress = items.filter((i) => !ACTIVE_EXCLUDED.includes(i.status)).length;

  const activeItems = items.filter((i) => !ACTIVE_EXCLUDED.includes(i.status));
  const recentItems = (activeItems.length ? activeItems : items).slice(0, 5);

  const monthKey = today.slice(0, 7);
  const ordersThisMonth = orders.filter(
    (o) =>
      o.status !== 'cancelled' &&
      new Date(o.created_at).toLocaleDateString('en-CA', { timeZone: TZ }).slice(0, 7) === monthKey
  ).length;
  const totalOrdered = allItems
    .filter((i) => !['cancelled', 'rejected'].includes(i.status) && i.order_status !== 'cancelled')
    .reduce((s, i) => s + i.price * i.quantity, 0);

  // "Needs your attention" items
  const attention: Attention[] = [];
  const awaitingOrderIds = Array.from(new Set(awaitingPayment.map((i) => i.order_id)));
  if (awaitingOrderIds.length) {
    attention.push({
      key: 'pay',
      text: `${awaitingOrderIds.length} order${awaitingOrderIds.length > 1 ? 's are' : ' is'} waiting for your GCash payment before preparation begins.`,
      cta: 'Pay now',
      href:
        awaitingOrderIds.length === 1
          ? `/payment/gcash/${awaitingOrderIds[0]}`
          : '/customer/account/orders',
      cls: 'border-crimson-200 bg-crimson-50/70 text-crimson-900',
    });
  }
  if (nextBooking && nextDays !== null && nextDays <= 7) {
    attention.push({
      key: 'workshop',
      text: `${nextBooking.product_name} ${
        nextDays === 0 ? 'is today' : nextDays === 1 ? 'is tomorrow' : `starts in ${nextDays} days`
      }.`,
      cta: 'View ticket',
      href: `/order/receipt/${nextBooking.order_id}#ticket-${nextBooking.order_item_id}`,
      cls: 'border-ochre-300 bg-ochre-50 text-ochre-950',
    });
  }
  if (shipped.length) {
    attention.push({
      key: 'shipped',
      text: `${shipped.length} item${shipped.length > 1 ? 's are' : ' is'} on the way. Confirm receipt once it arrives.`,
      cta: 'Track order',
      href: '/customer/account/orders',
      cls: 'border-abaca-300 bg-ecru/70 text-charcoal-900',
    });
  }
  const REVIEW_ROWS = 3;
  for (const it of toReview.slice(0, REVIEW_ROWS)) {
    attention.push({
      key: `review-${it.id}`,
      text: `How was “${it.product_name}”? Tap to leave a rating for the artisan.`,
      cta: 'Leave a review',
      href: reviewHref(it),
      cls: 'border-ochre-300 bg-ochre-50 text-ochre-950',
    });
  }
  if (toReview.length > REVIEW_ROWS) {
    const rest = toReview.length - REVIEW_ROWS;
    attention.push({
      key: 'review-more',
      text: `${rest} more received item${rest > 1 ? 's are' : ' is'} waiting for your review.`,
      cta: 'Review next',
      href: reviewHref(toReview[REVIEW_ROWS]),
      cls: 'border-ochre-300 bg-ochre-50 text-ochre-950',
    });
  }
  if (stale.length) {
    const oldest = Math.max(...stale.map((i) => ageInDays(i.created_at)));
    attention.push({
      key: 'stale',
      text: `${stale.length} order${stale.length > 1 ? 's have' : ' has'} had no artisan response for ${STALE_DAYS}+ days (oldest: ${oldest} days).`,
      cta: 'Message artisan',
      href: '/customer/account/messages',
      cls: 'border-crimson-300 bg-crimson-50 text-crimson-950',
    });
  }
  if (unreadMessages > 0) {
    attention.push({
      key: 'messages',
      text: `You have ${unreadMessages} unread message${unreadMessages > 1 ? 's' : ''} from artisans.`,
      cta: 'Open inbox',
      href: '/customer/account/messages',
      cls: 'border-abaca-300 bg-white text-charcoal-900',
    });
  }

  // Notifications: group identical messages, unread first
  type Group = {
    id: number;
    type: string;
    message: string;
    count: number;
    latest: string;
    unread: boolean;
  };
  const grouped = new Map<string, Group>();
  for (const n of notifications) {
    const g = grouped.get(n.message);
    if (g) {
      g.count += 1;
      g.unread = g.unread || !n.is_read;
    } else {
      grouped.set(n.message, {
        id: n.id,
        type: n.type,
        message: n.message,
        count: 1,
        latest: n.created_at,
        unread: !n.is_read,
      });
    }
  }
  const groups = Array.from(grouped.values());
  const shownNotifications = [
    ...groups.filter((g) => g.unread),
    ...groups.filter((g) => !g.unread),
  ].slice(0, 5);

  const stats = [
    {
      label: 'Awaiting Payment',
      helper: 'Pay via GCash',
      value: awaitingPayment.length,
      box: 'border-crimson-200 bg-crimson-50/60 hover:bg-crimson-50',
      text: 'text-crimson-900',
      num: 'text-crimson-700',
      Icon: CreditCard,
    },
    {
      label: 'Waiting for Artisan',
      helper: 'Pending confirmation',
      value: waitingArtisan.length,
      box: 'border-ochre-200 bg-ochre-50/70 hover:bg-ochre-50',
      text: 'text-ochre-900',
      num: 'text-ochre-800',
      Icon: Clock3,
    },
    {
      label: 'Being Prepared',
      helper: 'In artisan studio',
      value: preparing.length,
      box: 'border-abaca-200 bg-white hover:bg-canvas',
      text: 'text-charcoal-900',
      num: 'text-charcoal-900',
      Icon: Package,
    },
    {
      label: 'On the Way',
      helper: 'With courier',
      value: shipped.length,
      box: 'border-abaca-300 bg-ecru/70 hover:bg-ecru',
      text: 'text-charcoal-900',
      num: 'text-crimson-700',
      Icon: Truck,
    },
    {
      label: 'To Review',
      helper: 'Rate received items',
      value: toReview.length,
      box: 'border-ochre-300 bg-ochre-50/80 hover:bg-ochre-100/70',
      text: 'text-ochre-950',
      num: 'text-ochre-800',
      Icon: Triangle,
    },
  ];

  const summary = [
    { label: 'Total Ordered', value: peso(totalOrdered), Icon: ShoppingBag },
    { label: 'Orders This Month', value: String(ordersThisMonth), Icon: CalendarDays },
    {
      label: 'Unread Messages',
      value: String(unreadMessages),
      href: '/customer/account/messages',
      Icon: MessageCircle,
    },
    {
      label: 'Items in Basket',
      value: String(cartCount),
      href: '/customer/account/cart',
      Icon: ShoppingCart,
    },
  ];

  const headerLine = attention.length
    ? `You have ${attention.length} update${attention.length > 1 ? 's' : ''} that need your attention below.`
    : inProgress > 0
      ? `You have ${inProgress} active order${inProgress > 1 ? 's' : ''} in progress.`
      : 'Browse handcrafted works, track deliveries, and manage your cultural bookings in one place.';

  return (
    <main className="mx-auto max-w-6xl space-y-6 font-sans">
      {/* 1. CLEAN HERITAGE LOGBOOK HEADER */}
      <header className="relative overflow-hidden rounded-2xl border border-[#E8DCCB] bg-white p-6 shadow-sm sm:p-8">
        <div
          aria-hidden="true"
          className="absolute -right-10 -top-12 h-48 w-48 rounded-full bg-[#F8EEDC] opacity-70"
        />
        <div
          aria-hidden="true"
          className="absolute -right-2 bottom-0 h-24 w-24 rounded-full border-[14px] border-[#F3E5CD] opacity-50"
        />

        <div className="relative z-10">
          <div className="flex min-w-0 items-center gap-4 sm:gap-5">
            <div className="h-16 w-16 shrink-0 overflow-hidden rounded-full border-2 border-[#D6B56D] bg-[#F5EBDD] shadow-xs sm:h-20 sm:w-20">
              {user?.profile_picture ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={user.profile_picture}
                  alt={`${displayName}'s profile`}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center font-serif text-2xl font-bold text-[#80500D] sm:text-3xl">
                  {displayName?.charAt(0)?.toUpperCase() || 'C'}
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold uppercase tracking-wider text-[#80500D]">
                {greeting()} · Customer Logbook
              </p>
              <h1 className="mt-1.5 break-words font-serif text-2xl font-bold text-[#3D3028] sm:text-4xl">
                Welcome back, {displayName}
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#71675F]">
                {headerLine}
              </p>
            </div>
          </div>

          {/* Quick Header Actions */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#F0E8DD] pt-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href="/customer/browse"
                className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#8B0000] px-4 text-xs font-bold text-white shadow-xs transition hover:bg-[#6F0000]"
              >
                <span>Explore Crafts</span>
              </Link>

              <Link
                href="/customer/account/bookings"
                className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#D8C8B5] bg-white px-4 text-xs font-bold text-[#5A4030] transition hover:border-[#D6B56D] hover:bg-[#FFF5E4]"
              >
                <CalendarDays size={14} className="text-[#80500D]" aria-hidden="true" />
                <span>My Bookings</span>
              </Link>

              <Link
                href="/customer/account/profile"
                className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#D8C8B5] bg-white px-4 text-xs font-bold text-[#5A4030] transition hover:border-[#D6B56D] hover:bg-[#FFF5E4]"
              >
                <UserRound size={14} className="text-[#80500D]" aria-hidden="true" />
                <span>Profile</span>
              </Link>
            </div>

            <Link
              href="/customer/account/cart"
              aria-label={`Basket, ${cartCount} item${cartCount === 1 ? '' : 's'}`}
              className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-[#D6B56D] bg-[#FFF4DF] px-4 text-xs font-bold text-[#80500D] transition hover:bg-[#F3E5CD]"
            >
              <ShoppingCart size={14} aria-hidden="true" />
              <span>Basket</span>
              {cartCount > 0 && (
                <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-[#8B0000] px-1.5 py-0.5 font-sans tabular-nums text-[10px] font-bold text-white">
                  {cartCount}
                </span>
              )}
            </Link>
          </div>
        </div>
      </header>

      {/* 2. NEEDS YOUR ATTENTION */}
      <DismissibleAttentionSection items={attention} />

      {/* 3. UPCOMING WORKSHOP HIGHLIGHT */}
      {nextBooking && (
        <section
          aria-labelledby="upcoming-workshop-title"
          className="rounded-2xl border border-ochre-300 bg-gradient-to-r from-ochre-50/80 via-canvas to-white p-5 shadow-xs sm:p-6"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 items-start gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-ochre-300 bg-ochre-100 text-ochre-900">
                <CalendarDays size={20} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-ochre-900">
                    Next Upcoming Workshop
                  </p>
                  {nextDays !== null && (
                    <span className="rounded-full bg-crimson-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                      {nextDays === 0 ? 'Today' : nextDays === 1 ? 'Tomorrow' : `In ${nextDays} days`}
                    </span>
                  )}
                  {nextBooking.order_status === 'awaiting_payment' && (
                    <span className="rounded-full border border-crimson-200 bg-crimson-50 px-2.5 py-0.5 text-[11px] font-bold text-crimson-700">
                      Payment pending
                    </span>
                  )}
                </div>

                <h2
                  id="upcoming-workshop-title"
                  className="mt-1.5 break-words font-serif text-xl font-bold text-charcoal-900"
                >
                  {nextBooking.product_name}
                </h2>

                <div className="mt-2 space-y-1 text-xs text-charcoal-600 sm:text-sm">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium text-charcoal-800">
                    <CalendarDays size={14} className="text-ochre-700" aria-hidden="true" />
                    <span>{next?.key ? fmtDate(next.key) : 'Confirmed session'}</span>
                    {nextBooking.selected_session?.time_start && (
                      <span className="text-charcoal-600">
                        · {fmtTime(nextBooking.selected_session.time_start)}
                        {nextBooking.selected_session.time_end
                          ? ` – ${fmtTime(nextBooking.selected_session.time_end)}`
                          : ''}
                      </span>
                    )}
                  </p>

                  <p className="flex items-start gap-2">
                    <MapPin size={14} className="mt-0.5 shrink-0 text-ochre-700" aria-hidden="true" />
                    <span>
                      {nextBooking.venue_location ||
                        nextBooking.selected_session?.location ||
                        'Artisan Workshop Studio'}
                    </span>
                  </p>

                  <p className="flex flex-wrap items-center gap-2">
                    <UserRound size={14} className="text-ochre-700" aria-hidden="true" />
                    <span>
                      Artisan: <strong className="text-charcoal-900">{nextBooking.artisan_name}</strong>
                    </span>
                    {nextBooking.artisan_phone && (
                      <span className="inline-flex items-center gap-1 font-sans tabular-nums text-xs text-abaca-700">
                        <Phone size={12} aria-hidden="true" />
                        {nextBooking.artisan_phone}
                      </span>
                    )}
                  </p>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-3">
                  {nextBooking.ticket_code && (
                    <span className="inline-flex rounded-lg border border-ochre-300 bg-white px-2.5 py-1 font-sans tabular-nums text-xs font-bold text-ochre-900">
                      Ticket: {nextBooking.ticket_code}
                    </span>
                  )}
                  {moreUpcoming > 0 && (
                    <span className="text-xs font-bold text-ochre-800">
                      +{moreUpcoming} more upcoming session{moreUpcoming > 1 ? 's' : ''}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap gap-2">
              <Link
                href={`/order/receipt/${nextBooking.order_id}#ticket-${nextBooking.order_item_id}`}
                className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-crimson-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-crimson-700"
              >
                <span>View Ticket &amp; Map</span>
              </Link>
              <Link
                href="/customer/account/bookings"
                className="inline-flex min-h-10 items-center justify-center rounded-xl border border-abaca-300 bg-white px-3.5 py-2 text-xs font-bold text-charcoal-800 transition hover:bg-canvas"
              >
                All Bookings
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* 4. ORDER PROGRESS SNAPSHOT */}
      <section aria-labelledby="order-progress-heading" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="order-progress-heading" className="font-serif text-lg font-bold text-charcoal-900">
              Order Progress Snapshot
            </h2>
            <p className="text-xs text-charcoal-500">
              Tap any stage to inspect your orders in detail.
            </p>
          </div>
          <Link
            href="/customer/account/orders"
            className="text-xs font-bold text-crimson-700 hover:underline"
          >
            Open My Orders
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {stats.map(({ label, helper, value, box, text, num, Icon }) => (
            <Link
              key={label}
              href="/customer/account/orders"
              className={`rounded-2xl border p-4 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md ${box} ${
                value === 0 ? 'opacity-80' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-bold leading-4 ${text}`}>{label}</span>
                <Icon size={16} className={num} aria-hidden="true" />
              </div>
              <p className={`mt-3 font-sans tabular-nums text-2xl font-bold ${num}`}>{value}</p>
              <p className="mt-1 text-[11px] text-abaca-700">{helper}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* 5. ACCOUNT SUMMARY STATS */}
      <section aria-label="Account summary" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {summary.map(({ label, value, href, Icon }) => {
          const content = (
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-ochre-200 bg-ochre-50 text-ochre-800">
                <Icon size={18} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-abaca-700">{label}</p>
                <p className="mt-0.5 truncate font-sans tabular-nums text-lg font-bold text-charcoal-900">
                  {value}
                </p>
              </div>
            </div>
          );
          const className =
            'rounded-2xl border border-abaca-200 bg-white p-4 shadow-xs transition hover:border-ochre-400 hover:bg-canvas';
          return href ? (
            <Link key={label} href={href} className={className}>
              {content}
            </Link>
          ) : (
            <div key={label} className={className}>
              {content}
            </div>
          );
        })}
      </section>

      {/* 6. LOWER TWO-COLUMN WORKSPACE: RECENT ORDERS + NOTIFICATIONS & SHORTCUTS */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* LEFT COLUMN: RECENT ORDERS */}
        <section
          aria-labelledby="recent-orders-title"
          className="overflow-hidden rounded-2xl border border-abaca-200 bg-white shadow-xs lg:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-abaca-100 bg-canvas/60 px-5 py-4">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-ochre-200 bg-ochre-50 text-ochre-800">
                <ShoppingBag size={18} aria-hidden="true" />
              </span>
              <div>
                <h2 id="recent-orders-title" className="font-serif text-lg font-bold text-charcoal-900">
                  {activeItems.length ? 'Orders in Progress' : 'Recent Orders'}
                </h2>
                <p className="text-xs text-charcoal-500">
                  Follow each item from purchase to delivery.
                </p>
              </div>
            </div>

            <Link
              href="/customer/account/orders"
              className="inline-flex items-center gap-1 rounded-lg border border-abaca-300 bg-white px-3 py-1.5 text-xs font-bold text-crimson-700 transition hover:border-ochre-400 hover:bg-ochre-50"
            >
              <span>View all {orders.length > 0 ? `(${orders.length})` : ''}</span>
            </Link>
          </div>

          <div className="space-y-3 p-4 sm:p-5">
            {recentItems.map((item) => {
              const status = statusOf(item.status);
              const age = ageInDays(item.created_at);
              const isStale = item.status === 'pending' && age >= STALE_DAYS;
              const needsReview = item.status === 'received' && item.review_rating == null;

              return (
                <Link
                  key={item.id}
                  href={
                    needsReview
                      ? reviewHref(item)
                      : `/customer/account/orders?order=${item.order_id}#item-${item.id}`
                  }
                  className="group flex flex-col gap-3 rounded-xl border border-abaca-200 bg-white p-3.5 transition hover:border-ochre-400 hover:bg-canvas sm:flex-row sm:items-center sm:gap-4"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-abaca-200 bg-ecru">
                      {item.image_path ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.image_path}
                          alt={item.product_name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-ochre-800">
                          <ShoppingBag size={20} aria-hidden="true" />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-charcoal-900 group-hover:text-crimson-700">
                        {item.product_name}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-charcoal-500">
                        By <strong className="text-charcoal-800">{item.artisan_name}</strong>
                        {item.selected_variant ? ` · ${item.selected_variant}` : ''}
                      </p>
                      <p className="mt-1 text-[11px] text-abaca-700">
                        Order #{item.order_id} ·{' '}
                        {new Date(item.created_at).toLocaleDateString('en-PH', { timeZone: TZ })} ·{' '}
                        {formatPaymentMethod(item.payment_method)}
                      </p>

                      {['shipped', 'delivered'].includes(item.status) && item.tracking_number && (
                        <p className="mt-1 truncate font-sans tabular-nums text-[11px] font-bold text-ochre-900">
                          {item.courier_name ? `${item.courier_name}: ` : ''}
                          {item.tracking_number}
                        </p>
                      )}

                      {isStale && (
                        <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-crimson-700">
                          <Clock3 size={12} aria-hidden="true" />
                          <span>No response for {age} days</span>
                        </p>
                      )}

                      {needsReview && (
                        <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-ochre-800">
                          <Triangle size={11} aria-hidden="true" />
                          <span>Tap to rate this craft</span>
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-abaca-100 pt-2.5 sm:flex-col sm:items-end sm:border-0 sm:pt-0">
                    <div className="sm:text-right">
                      <p className="font-sans tabular-nums text-sm font-bold text-crimson-700">
                        {peso(item.price * item.quantity)}
                      </p>
                      {item.quantity > 1 && (
                        <p className="font-sans tabular-nums text-[10px] text-abaca-700">
                          {item.quantity} × {peso(item.price)}
                        </p>
                      )}
                    </div>
                    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${status.cls}`}>
                      {status.label}
                    </span>
                  </div>
                </Link>
              );
            })}

            {items.length === 0 && (
              <div className="rounded-xl border border-dashed border-abaca-300 bg-canvas px-5 py-9 text-center">
                <ShoppingBag size={28} className="mx-auto text-ochre-700" aria-hidden="true" />
                <p className="mt-2 font-serif text-base font-bold text-charcoal-900">
                  No orders yet
                </p>
                <p className="mt-1 text-xs text-charcoal-500">
                  Browse the marketplace to discover handcrafted goods and workshops.
                </p>
                <Link
                  className="mt-4 inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-crimson-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-crimson-700"
                  href="/customer/browse"
                >
                  <span>Browse Crafts</span>
                </Link>
              </div>
            )}
          </div>
        </section>

        {/* RIGHT COLUMN: NOTIFICATIONS & QUICK SHORTCUTS */}
        <div className="space-y-5 lg:col-span-5">
          {/* Notifications Card */}
          <section
            aria-labelledby="notifications-title"
            className="overflow-hidden rounded-2xl border border-abaca-200 bg-white shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-abaca-100 bg-canvas/60 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-ochre-200 bg-ochre-50 text-ochre-800">
                  <Bell size={17} aria-hidden="true" />
                </span>
                <div>
                  <h2 id="notifications-title" className="font-serif text-lg font-bold text-charcoal-900">
                    Notifications
                    {unread > 0 && (
                      <span className="ml-2 inline-flex min-w-5 items-center justify-center rounded-full bg-crimson-600 px-1.5 py-0.5 align-middle font-sans tabular-nums text-[10px] font-bold text-white">
                        {unread}
                      </span>
                    )}
                  </h2>
                  <p className="text-[11px] text-charcoal-500">Order &amp; message alerts</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {unread > 0 && (
                  <form action={markAllRead}>
                    <button
                      type="submit"
                      className="rounded-lg border border-ochre-300 bg-ochre-50 px-2.5 py-1.5 text-[11px] font-bold text-ochre-900 transition hover:bg-ochre-100"
                    >
                      Mark all read
                    </button>
                  </form>
                )}
              </div>
            </div>

            <div className="space-y-2.5 p-4">
              {shownNotifications.map((group) => {
                const Icon = notificationIcon(group.type);
                return (
                  <article
                    key={group.id}
                    className={`flex items-start gap-3 rounded-xl border p-3 ${
                      group.unread
                        ? 'border-ochre-300 bg-ochre-50/70'
                        : 'border-abaca-100 bg-white'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                        group.unread
                          ? 'bg-ochre-100 text-ochre-900'
                          : 'bg-canvas text-abaca-700'
                      }`}
                      aria-hidden="true"
                    >
                      <Icon size={15} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-xs leading-relaxed ${
                          group.unread ? 'font-bold text-charcoal-900' : 'text-charcoal-600'
                        }`}
                      >
                        {group.message}
                        {group.count > 1 && (
                          <span className="ml-1.5 inline-flex rounded-full bg-abaca-100 px-1.5 py-0.5 font-sans tabular-nums text-[10px] font-bold text-charcoal-800">
                            ×{group.count}
                          </span>
                        )}
                      </p>
                      <p className="mt-1 text-[11px] text-abaca-700">{relTime(group.latest)}</p>
                    </div>
                  </article>
                );
              })}

              {notifications.length === 0 && (
                <div className="rounded-xl border border-dashed border-abaca-300 bg-canvas px-4 py-6 text-center">
                  <CheckCircle2 size={20} className="mx-auto text-ochre-700" aria-hidden="true" />
                  <p className="mt-2 text-xs font-bold text-charcoal-900">No new notifications</p>
                  <p className="mt-0.5 text-[11px] text-charcoal-500">
                    Order and booking updates will appear here.
                  </p>
                </div>
              )}

              {groups.length > shownNotifications.length && (
                <p className="pt-1 text-center text-[11px] text-abaca-700">
                  +{groups.length - shownNotifications.length} older notification
                  {groups.length - shownNotifications.length > 1 ? 's' : ''}
                </p>
              )}
            </div>
          </section>

          {/* Quick Account Shortcuts */}
          <nav
            aria-label="Customer shortcuts"
            className="rounded-2xl border border-abaca-200 bg-white p-4 shadow-xs"
          >
            <h2 className="font-serif text-base font-bold text-charcoal-900">
              Quick Shortcuts
            </h2>
            <p className="mt-0.5 text-xs text-charcoal-500">
              Jump directly to any part of your account.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {[
                { label: 'Workshops', href: '/customer/account/bookings', Icon: CalendarDays },
                { label: 'All Orders', href: '/customer/account/orders', Icon: Package },
                { label: 'Edit Profile', href: '/customer/account/profile', Icon: UserRound },
                { label: 'Addresses', href: '/customer/account/addresses', Icon: MapPin },
                { label: 'Help & Reports', href: '/customer/account/report', Icon: ClipboardList },
                { label: 'Messages', href: '/customer/account/messages', Icon: MessageCircle },
              ].map(({ label, href, Icon }) => (
                <Link
                  key={href}
                  href={href}
                  className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-abaca-200 bg-canvas px-3 py-2 text-xs font-bold text-charcoal-800 transition hover:border-ochre-400 hover:bg-ochre-50"
                >
                  <Icon size={14} className="shrink-0 text-ochre-700" aria-hidden="true" />
                  <span className="truncate">{label}</span>
                </Link>
              ))}
            </div>
          </nav>
        </div>
      </div>
    </main>
  );
}
