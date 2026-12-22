import Link from 'next/link';
import { getSession } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { getAdminAnalytics } from '@/lib/analytics';
import BarList from '@/components/BarList';
import AxisChart from '@/components/charts/AxisChart';
import DonutChart from '@/components/charts/DonutChart';
import TriangleRating from '@/components/TriangleRating';
import {
  ArrowUpRight,
  Award,
  ChartNoAxesCombined,
  ClipboardCheck,
  CreditCard,
  MapPin,
  ShoppingBag,
  Star,
  Tags,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

export const dynamic = 'force-dynamic';

const peso = (v: number) =>
  `₱${v.toLocaleString('en-PH', { maximumFractionDigits: 0 })}`;

const compactPeso = (v: number) =>
  v >= 1_000_000
    ? `₱${(v / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
    : v >= 1000
      ? `₱${(v / 1000).toFixed(1).replace(/\.0$/, '')}k`
      : `₱${Math.round(v)}`;

function formatWeekLabel(isoWeek: string): string {
  const date = new Date(`${isoWeek}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return isoWeek.slice(5);
  return date.toLocaleDateString('en-PH', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

function formatPaymentMethod(method: string): string {
  const normalized = method.trim().toLowerCase();
  switch (normalized) {
    case 'gcash':
      return 'GCash';
    case 'cod':
    case 'cash_on_delivery':
      return 'Cash on Delivery';
    case 'free':
      return 'Free Workshop';
    default:
      return method
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (ch) => ch.toUpperCase());
  }
}

function formatOrderStatus(status: string): string {
  const normalized = status.trim().toLowerCase();
  switch (normalized) {
    case 'awaiting_payment':
      return 'Awaiting Payment';
    case 'pending':
      return 'Pending';
    case 'paid':
      return 'Paid';
    case 'processing':
    case 'preparing':
      return 'Preparing';
    case 'shipped':
      return 'Shipped';
    case 'delivered':
      return 'Delivered';
    case 'completed':
    case 'received':
      return 'Completed';
    case 'cancelled':
      return 'Cancelled';
    default:
      return status
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (ch) => ch.toUpperCase());
  }
}

const CHART_PALETTE = [
  '#9E2A2B',
  '#C5832B',
  '#2C313C',
  '#DDA15E',
  '#7E1F20',
  '#8A6D48',
];

function Section({
  title,
  hint,
  icon: Icon,
  badge,
  children,
}: {
  title: string;
  hint?: string;
  icon: LucideIcon;
  badge?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-2xl border border-abaca-200 bg-white p-5 shadow-xs sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-abaca-100 pb-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-ochre-200 bg-ochre-50 text-ochre-800">
            <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="break-words font-serif text-base font-bold text-charcoal-900 sm:text-lg">
              {title}
            </h2>
            {hint && (
              <p className="mt-0.5 text-xs leading-relaxed text-charcoal-600">
                {hint}
              </p>
            )}
          </div>
        </div>
        {badge && (
          <span className="shrink-0 rounded-full border border-abaca-200 bg-canvas px-3 py-1 text-xs font-bold tabular-nums text-charcoal-800">
            {badge}
          </span>
        )}
      </div>

      <div className="mt-4 min-w-0">{children}</div>
    </section>
  );
}

export default async function AdminAnalyticsPage() {
  const session = await getSession();

  if (!session || session.role !== 'admin') {
    redirect('/auth/login?next=/admin/analytics');
  }

  const a = await getAdminAnalytics();

  // Generate Monday-based weeks to match PostgreSQL date_trunc('week').
  function fillWeeks(rows: Array<{ week: string }>): string[] {
    const now = new Date();

    const currentMonday = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
    );

    const day = currentMonday.getUTCDay();
    const daysSinceMonday = (day + 6) % 7;

    currentMonday.setUTCDate(currentMonday.getUTCDate() - daysSinceMonday);

    const out: string[] = [];

    for (let i = 11; i >= 0; i--) {
      const d = new Date(currentMonday);
      d.setUTCDate(currentMonday.getUTCDate() - i * 7);
      out.push(d.toISOString().slice(0, 10));
    }

    return Array.from(
      new Set([...rows.map((r) => r.week.slice(0, 10)), ...out])
    ).sort();
  }

  const weeks = fillWeeks(a.signupTrend);
  const weekLabels = weeks.map(formatWeekLabel);

  const signupByWeek = new Map(
    a.signupTrend.map((r) => [r.week.slice(0, 10), r])
  );
  const revenueByWeek = new Map(
    a.revenueTrend.map((r) => [r.week.slice(0, 10), r.revenue])
  );

  const customerSignups = weeks.map((w) => signupByWeek.get(w)?.customers ?? 0);
  const artisanSignups = weeks.map((w) => signupByWeek.get(w)?.artisans ?? 0);
  const weeklyRevenue = weeks.map((w) => revenueByWeek.get(w) ?? 0);

  const totalNewBuyers = customerSignups.reduce((s, n) => s + n, 0);
  const totalNewArtisans = artisanSignups.reduce((s, n) => s + n, 0);
  const total12WeekRevenue = weeklyRevenue.reduce((s, n) => s + n, 0);

  const totalRatingsCount = a.ratingDistribution.reduce(
    (sum, r) => sum + r.count,
    0
  );
  const averageRating = totalRatingsCount
    ? a.ratingDistribution.reduce((sum, r) => sum + r.stars * r.count, 0) /
      totalRatingsCount
    : 0;

  const buyersPerArtisan =
    a.totalCustomers > 0
      ? (a.totalCustomers / Math.max(a.totalArtisans, 1)).toFixed(1)
      : '0';

  const topProductMaxRevenue = Math.max(
    ...a.topProducts.map((p) => p.revenue),
    1
  );

  const kpis = [
    {
      label: 'Total Sales',
      value: peso(a.totalRevenue),
      hint: 'From active & completed orders (excludes cancelled)',
      Icon: Wallet,
    },
    {
      label: 'Total Orders',
      value: a.totalOrders.toLocaleString(),
      hint: 'All orders placed across the marketplace',
      Icon: ShoppingBag,
    },
    {
      label: 'Average Order Value',
      value: peso(a.avgOrderValue),
      hint: 'Typical amount spent per checkout',
      Icon: TrendingUp,
    },
    {
      label: 'Buyer Accounts',
      value: a.totalCustomers.toLocaleString(),
      hint: 'Registered customers on the platform',
      Icon: Users,
    },
    {
      label: 'Artisan Accounts',
      value: a.totalArtisans.toLocaleString(),
      hint: 'Indigenous makers registered in the system',
      Icon: UserCheck,
    },
    {
      label: 'Buyers per Artisan',
      value: a.totalCustomers > 0 ? `${buyersPerArtisan} : 1` : '—',
      hint: 'Customer reach for every registered artisan',
      Icon: Award,
    },
  ];

  return (
    <main className="mx-auto min-w-0 w-full max-w-6xl space-y-6 pb-10 font-sans">
      {/* PAGE HEADER */}
      <header className="relative isolate overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-[#4b1717] via-[#7f2422] to-[#9E2A2B] px-6 py-7 text-white shadow-lg sm:px-9 sm:py-9">
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 opacity-[0.12]"
          style={{
            backgroundImage: "url('/images/kalinga-weave.svg')",
            backgroundSize: '240px',
          }}
        />

        <div
          aria-hidden="true"
          className="absolute -right-20 -top-32 -z-10 h-80 w-80 rounded-full border border-white/10"
        />

        <div className="relative flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-2xl">
            <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-ochre-200">
              <ChartNoAxesCombined size={15} aria-hidden="true" />
              Marketplace insights
            </p>

            <h1 className="mt-3 break-words font-serif text-3xl font-bold leading-tight sm:text-4xl">
              Reports &amp; Analytics
            </h1>

            <p className="mt-3 text-sm leading-6 text-white/80 sm:text-base">
              A clear overview of sales performance, community growth, craft
              categories, and order activity across the marketplace.
            </p>
          </div>

          <div className="rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-sm font-semibold tabular-nums text-ochre-100">
            Last 12 weeks · {peso(total12WeekRevenue)} sales
          </div>
        </div>
      </header>

      {/* 1. KEY NUMBERS AT A GLANCE */}
      <section aria-label="Key marketplace metrics" className="space-y-3">
        <div>
          <h2 className="font-serif text-lg font-bold text-charcoal-900">
            Key Numbers at a Glance
          </h2>
          <p className="text-xs text-abaca-700">
            Overall totals across customers, artisans, orders, and revenue.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {kpis.map(({ label, value, hint, Icon }) => (
            <article
              key={label}
              className="rounded-2xl border border-abaca-200 bg-white p-4 shadow-xs transition hover:border-ochre-400 sm:p-5"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-bold uppercase tracking-wider text-charcoal-600">
                  {label}
                </p>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ochre-50 text-ochre-800">
                  <Icon size={17} aria-hidden="true" />
                </span>
              </div>

              <p className="mt-2 font-sans text-2xl font-bold tabular-nums text-crimson-700 sm:text-3xl">
                {value}
              </p>

              <p className="mt-1.5 text-xs text-charcoal-600">{hint}</p>
            </article>
          ))}
        </div>
      </section>

      {/* 2. GROWTH & REVENUE TRENDS */}
      <section aria-label="Weekly growth and sales trends" className="space-y-3">
        <div>
          <h2 className="font-serif text-lg font-bold text-charcoal-900">
            Growth &amp; Sales Trends
          </h2>
          <p className="text-xs text-abaca-700">
            Hover or tap on any bar or point to inspect exact weekly numbers.
          </p>
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
          <Section
            title="New Account Signups"
            hint="Weekly comparison of new buyers vs. new artisans (last 12 weeks)"
            icon={Users}
            badge={`+${totalNewBuyers} buyers · +${totalNewArtisans} artisans`}
          >
            <AxisChart
              labels={weekLabels}
              variant="bars"
              ariaLabel="Weekly buyer and artisan signups"
              formatTip={(v) => `${v} account${v === 1 ? '' : 's'}`}
              series={[
                { name: 'Buyers', values: customerSignups, color: '#9E2A2B' },
                { name: 'Artisans', values: artisanSignups, color: '#C5832B' },
              ]}
            />
          </Section>

          <Section
            title="Weekly Sales Revenue"
            hint="Gross sales per week from non-cancelled orders (last 12 weeks)"
            icon={TrendingUp}
            badge={peso(total12WeekRevenue)}
          >
            <AxisChart
              labels={weekLabels}
              variant="line"
              ariaLabel="Weekly gross revenue"
              formatY={compactPeso}
              formatTip={peso}
              series={[
                { name: 'Sales Revenue', values: weeklyRevenue, color: '#9E2A2B' },
              ]}
            />
          </Section>
        </div>
      </section>

      {/* 3. COMMUNITY LOCATIONS */}
      <section aria-label="Community locations" className="space-y-3">
        <div>
          <h2 className="font-serif text-lg font-bold text-charcoal-900">
            Community Locations
          </h2>
          <p className="text-xs text-abaca-700">
            See where artisans craft from and where buyer demand is concentrated.
          </p>
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
          <Section
            title="Where Artisans Are Located"
            hint="Top artisan municipalities and communities"
            icon={MapPin}
            badge={`${a.artisanLocations.length} area${a.artisanLocations.length === 1 ? '' : 's'}`}
          >
            <BarList
              items={a.artisanLocations.map((r) => ({
                label: r.location,
                value: r.count,
              }))}
              formatValue={(v) => `${v} ${v === 1 ? 'artisan' : 'artisans'}`}
              emptyText="No artisan locations recorded yet."
            />
          </Section>

          <Section
            title="Where Buyers Are Located"
            hint="Top buyer locations based on account addresses"
            icon={MapPin}
            badge={`${a.customerLocations.length} area${a.customerLocations.length === 1 ? '' : 's'}`}
          >
            <BarList
              items={a.customerLocations.map((r) => ({
                label: r.location,
                value: r.count,
              }))}
              formatValue={(v) => `${v} ${v === 1 ? 'buyer' : 'buyers'}`}
              emptyText="No buyer locations recorded yet."
            />
          </Section>
        </div>
      </section>

      {/* 4. CRAFT CATEGORIES: SUPPLY VS SALES */}
      <section aria-label="Craft categories" className="space-y-3">
        <div>
          <h2 className="font-serif text-lg font-bold text-charcoal-900">
            Craft Categories
          </h2>
          <p className="text-xs text-abaca-700">
            Compare what artisans list most with which categories earn the most revenue.
          </p>
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
          <Section
            title="Listed Craft Categories"
            hint="Number of products available per craft type"
            icon={Tags}
          >
            <BarList
              items={a.categoryListings.map((r) => ({
                label: r.category,
                value: r.count,
              }))}
              formatValue={(v) => `${v} ${v === 1 ? 'listing' : 'listings'}`}
              emptyText="No product categories yet."
            />
          </Section>

          <Section
            title="Sales by Category"
            hint="Total revenue and quantity sold per category"
            icon={ShoppingBag}
          >
            <BarList
              items={a.categoryRevenue.map((r) => ({
                label: r.category,
                value: r.revenue,
                sub: `· ${r.units} sold`,
              }))}
              formatValue={peso}
              emptyText="No category sales yet."
            />
          </Section>
        </div>
      </section>

      {/* 5. PAYMENTS, ORDER STATUS & RATINGS */}
      <section aria-label="Orders, payments and ratings" className="space-y-3">
        <div>
          <h2 className="font-serif text-lg font-bold text-charcoal-900">
            Payments, Orders &amp; Customer Feedback
          </h2>
          <p className="text-xs text-abaca-700">
            Breakdown of checkout methods, order progress, and buyer satisfaction.
          </p>
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-3">
          <Section
            title="How Buyers Pay"
            hint="Share of orders by payment method"
            icon={CreditCard}
          >
            <DonutChart
              centerLabel="orders"
              slices={a.paymentSplit.map((r, i) => ({
                label: formatPaymentMethod(r.method),
                value: r.count,
                color: CHART_PALETTE[i % CHART_PALETTE.length],
              }))}
            />
          </Section>

          <Section
            title="Order Status Breakdown"
            hint="Spot pending or awaiting-payment orders"
            icon={ClipboardCheck}
          >
            <DonutChart
              centerLabel="orders"
              slices={a.orderStatusCounts.map((r, i) => ({
                label: formatOrderStatus(r.status),
                value: r.count,
                color: CHART_PALETTE[i % CHART_PALETTE.length],
              }))}
            />
          </Section>

          <Section
            title="Customer Ratings"
            hint="Overall buyer ratings across completed items"
            icon={Star}
            badge={
              totalRatingsCount > 0
                ? `${averageRating.toFixed(1)} / 5`
                : 'No ratings'
            }
          >
            {totalRatingsCount === 0 ? (
              <p className="py-6 text-center text-sm text-charcoal-500">
                No customer reviews submitted yet.
              </p>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between rounded-xl border border-abaca-100 bg-canvas px-3.5 py-2.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xl font-bold tabular-nums text-charcoal-900">
                      {averageRating.toFixed(1)}
                    </span>
                    <TriangleRating value={averageRating} size={13} />
                  </div>
                  <span className="text-xs font-semibold text-charcoal-600">
                    {totalRatingsCount}{' '}
                    {totalRatingsCount === 1 ? 'review' : 'reviews'}
                  </span>
                </div>

                <BarList
                  items={[5, 4, 3, 2, 1].map((rating) => ({
                    label: <TriangleRating value={rating} size={10} />,
                    value:
                      a.ratingDistribution.find((r) => r.stars === rating)
                        ?.count ?? 0,
                  }))}
                  formatValue={(v) => `${v}`}
                />
              </div>
            )}
          </Section>
        </div>
      </section>

      {/* 6. TOP SELLING CRAFTS */}
      <Section
        title="Best-Selling Crafts (Last 90 Days)"
        hint="Top 5 products by sales revenue — click any item to view its listing"
        icon={Award}
        badge={`Top ${a.topProducts.length}`}
      >
        {a.topProducts.length === 0 ? (
          <p className="py-6 text-center text-sm text-charcoal-500">
            No sales recorded in the last 90 days.
          </p>
        ) : (
          <div className="divide-y divide-abaca-100">
            {a.topProducts.map((p, i) => {
              const barWidth = Math.max(
                (p.revenue / topProductMaxRevenue) * 100,
                4
              );
              return (
                <Link
                  key={p.id}
                  href={`/customer/browse/${p.id}`}
                  className="group block py-3.5 transition-colors hover:bg-canvas/70 sm:px-2 sm:rounded-xl"
                >
                  <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                          i === 0
                            ? 'bg-crimson-700 text-white'
                            : 'border border-ochre-300 bg-ochre-50 text-ochre-950'
                        }`}
                      >
                        {i + 1}
                      </span>
                      <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-charcoal-900 group-hover:text-crimson-700">
                        <span className="truncate">{p.name}</span>
                        <ArrowUpRight
                          size={14}
                          className="shrink-0 opacity-60 transition group-hover:opacity-100"
                          aria-hidden="true"
                        />
                      </span>
                    </div>

                    <div className="flex items-center gap-3 pl-10 text-xs sm:shrink-0 sm:pl-0 sm:text-sm">
                      <span className="rounded-full border border-abaca-200 bg-canvas px-2.5 py-0.5 font-semibold tabular-nums text-charcoal-700">
                        {p.units} sold
                      </span>
                      <span className="font-bold tabular-nums text-crimson-700">
                        {peso(p.revenue)}
                      </span>
                    </div>
                  </div>

                  <div className="mt-2 pl-10">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-abaca-100">
                      <div
                        className="h-full rounded-full bg-crimson-600 transition-all"
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </Section>
    </main>
  );
}
