import { Suspense, cache } from 'react';
import Link from 'next/link';
import { unstable_cache } from 'next/cache';
import {
  Activity,
  CheckCircle2,
  CircleAlert,
  LayoutDashboard,
  Package,
  Store,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react';
import { adminStats, listActivityLogs } from '@/lib/db';
import {
  getOverviewKpis,
  getDailySeries,
  getTopProducts30d,
  getOrdersSnapshot,
  getAttentionCounts,
  getCategoryRevenue30d,
  getPaymentSplit30d,
} from '@/lib/dashboardOverview';
import MiniChart from '@/components/MiniChart';
import AxisChart from '@/components/charts/AxisChart';
import DonutChart from '@/components/charts/DonutChart';

export const dynamic = 'force-dynamic';

const peso = (v: number) =>
  `₱${v.toLocaleString('en-PH', { maximumFractionDigits: 0 })}`;

const dayLabel = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

const getStats = unstable_cache(async () => adminStats(), ['dash-admin-stats'], {
  revalidate: 30,
});
const getLogs = unstable_cache(async () => listActivityLogs(8), ['dash-activity'], {
  revalidate: 15,
});

// Per-request de-duplication so sections that share data don't fetch it twice.
const getSeries = cache(() => getDailySeries());
const getSnapshot = cache(() => getOrdersSnapshot());

function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-2xl bg-abaca-200/60 ${className}`} />;
}

function Panel({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0 rounded-2xl border border-abaca-200 bg-white p-5 shadow-xs sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-abaca-100 pb-3.5">
        <div>
          <h2 className="font-serif text-lg font-bold text-charcoal-900">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-abaca-700">{subtitle}</p>}
        </div>
        {action}
      </div>
      <div className="mt-4 min-w-0 max-w-full overflow-hidden">{children}</div>
    </div>
  );
}

function Insight({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-4 rounded-xl border border-abaca-100 bg-canvas px-3.5 py-2.5 text-xs leading-relaxed text-charcoal-700">
      {children}
    </p>
  );
}

function Delta({ now, prev }: { now: number; prev: number }) {
  if (prev === 0) {
    return now > 0 ? (
      <span className="inline-block rounded-full border border-ochre-300 bg-ochre-50 px-2 py-0.5 text-[11px] font-bold text-ochre-900">
        New activity
      </span>
    ) : null;
  }
  const pct = ((now - prev) / prev) * 100;
  const up = pct >= 0;
  const TrendIcon = up ? TrendingUp : TrendingDown;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${
        up
          ? 'border-ochre-300 bg-ochre-50 text-ochre-900'
          : 'border-crimson-200 bg-crimson-50 text-crimson-700'
      }`}
    >
      <TrendIcon size={12} aria-hidden="true" />
      <span>{Math.abs(pct).toFixed(0)}% vs prev 7d</span>
    </span>
  );
}

const ICONS = {
  currency:
    'M12 6v12m-3-2.818.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  trend:
    'M2.25 18 9 11.25l4.306 4.306a11.95 11.95 0 0 1 5.814-5.518l2.74-1.22m0 0-5.94-2.281m5.94 2.28-2.28 5.941',
  bag: 'M15.75 10.5V6a3.75 3.75 0 1 0-7.5 0v4.5m11.356-1.993 1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 0 1-1.12-1.243l1.264-12A1.125 1.125 0 0 1 5.513 7.5h12.974c.576 0 1.059.435 1.119 1.007Z',
  userPlus:
    'M18 7.5v3m0 0v3m0-3h3m-3 0h-3m-2.25-4.125a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0ZM3 19.235v-.11a6.375 6.375 0 0 1 12.75 0v.109A12.318 12.318 0 0 1 9.374 21c-2.331 0-4.512-.645-6.374-1.766Z',
} as const;

function Icon({ path }: { path: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  );
}

// System Sacred Tribal Palette (Crimson, Ochre, Charcoal, Abaca)
const STATUS_COLORS = ['#9E2A2B', '#C5832B', '#161B26', '#DDA15E', '#7E1F20', '#8A6D48'];
const PAYMENT_COLORS = ['#9E2A2B', '#C5832B', '#161B26', '#DDA15E', '#7E1F20', '#8A6D48'];

function formatOrderStatusBadge(status: string) {
  const s = status.toLowerCase();
  if (s === 'paid' || s === 'completed' || s === 'delivered' || s === 'received') {
    return 'border-ochre-300 bg-ochre-100 text-ochre-900';
  }
  if (s === 'cancelled' || s === 'failed' || s === 'awaiting_payment') {
    return 'border-crimson-200 bg-crimson-50 text-crimson-700';
  }
  return 'border-abaca-300 bg-canvas text-charcoal-800';
}

function formatPaymentMethod(method: string) {
  switch (method) {
    case 'gcash':
      return 'GCash';
    case 'free':
      return 'Free Workshop';
    case 'cash_on_delivery':
      return 'Cash on Delivery';
    default:
      return method.replace(/_/g, ' ');
  }
}

async function AttentionSection() {
  const a = await getAttentionCounts();
  const items = [
    {
      label: 'Artisan applications to review',
      count: a.pendingArtisans,
      href: '/admin/artisans?filter=pending',
      cta: 'Review Applications',
    },
    {
      label: 'New cultural reports',
      count: a.pendingReports,
      href: '/admin/reports',
      cta: 'Open Reports',
    },
    {
      label: 'Reports under investigation',
      count: a.investigatingReports,
      href: '/admin/reports',
      cta: 'Continue Review',
    },
  ].filter((i) => i.count > 0);

  return (
    <section
      aria-label="Action needed"
      className="rounded-2xl border border-abaca-200 bg-white p-5 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-ochre-200 bg-ochre-50 text-ochre-800">
            <CircleAlert size={18} aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-serif text-base font-bold text-charcoal-900">
              Action Needed
            </h2>
            <p className="text-xs text-abaca-700">
              Items waiting for administrator review.
            </p>
          </div>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-ochre-200 bg-ochre-50/70 px-4 py-3 text-xs font-semibold text-ochre-900 sm:text-sm">
          <CheckCircle2 size={17} className="shrink-0 text-ochre-700" aria-hidden="true" />
          <p>All caught up — nothing requires your immediate attention right now.</p>
        </div>
      ) : (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((i) => (
            <Link
              key={i.label}
              href={i.href}
              className="flex items-center justify-between gap-3 rounded-xl border border-crimson-200 bg-crimson-50/60 px-4 py-3 text-xs transition hover:border-crimson-400 hover:bg-crimson-50"
            >
              <div>
                <p className="font-sans tabular-nums text-xl font-bold text-crimson-700">{i.count}</p>
                <p className="mt-0.5 font-semibold text-charcoal-900">{i.label}</p>
              </div>
              <span className="shrink-0 rounded-lg border border-crimson-200 bg-white px-2.5 py-1.5 font-bold text-crimson-700">
                {i.cta}
              </span>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

async function KpiSection() {
  const [stats, k, series] = await Promise.all([
    getStats(),
    getOverviewKpis(),
    getSeries(),
  ]);

  const rev14 = series.map((d) => d.revenue);
  const ord14 = series.map((d) => d.orders);
  const sign14 = series.map((d) => d.customers + d.artisans);

  const cards: Array<{
    label: string;
    value: string | number;
    href: string;
    icon: string;
    iconWrap: string;
    chartColor: string;
    values: number[];
    variant: 'line' | 'area' | 'bars';
    caption: string;
    note?: React.ReactNode;
  }> = [
    {
      label: 'Revenue Today',
      value: peso(k.revenueToday),
      href: '/admin/orders',
      icon: ICONS.currency,
      iconWrap: 'border border-crimson-200 bg-crimson-50 text-crimson-700',
      chartColor: 'text-crimson-600',
      values: rev14,
      variant: 'bars',
      caption: 'Daily revenue · last 14 days',
    },
    {
      label: 'Revenue · 7 Days',
      value: peso(k.revenue7d),
      href: '/admin/analytics',
      icon: ICONS.trend,
      iconWrap: 'border border-ochre-300 bg-ochre-50 text-ochre-800',
      chartColor: 'text-ochre-600',
      values: rev14.slice(-7),
      variant: 'area',
      caption: 'Daily revenue · last 7 days',
      note: <Delta now={k.revenue7d} prev={k.revenuePrev7d} />,
    },
    {
      label: 'Orders · 7 Days',
      value: k.orders7d,
      href: '/admin/orders',
      icon: ICONS.bag,
      iconWrap: 'border border-ochre-300 bg-ochre-50 text-ochre-800',
      chartColor: 'text-ochre-700',
      values: ord14.slice(-7),
      variant: 'bars',
      caption: 'Orders per day · last 7 days',
      note: <Delta now={k.orders7d} prev={k.ordersPrev7d} />,
    },
    {
      label: 'New Signups · 7 Days',
      value: k.newCustomers7d + k.newArtisans7d,
      href: '/admin/analytics',
      icon: ICONS.userPlus,
      iconWrap: 'border border-abaca-300 bg-canvas text-charcoal-900',
      chartColor: 'text-charcoal-700',
      values: sign14,
      variant: 'line',
      caption: 'Signups per day · last 14 days',
      note: (
        <span className="text-xs font-medium text-abaca-700">
          {k.newCustomers7d} patrons · {k.newArtisans7d} artisans
        </span>
      ),
    },
    {
      label: 'Total Paid Revenue',
      value: peso(Number(stats.revenue)),
      href: '/admin/payment-management',
      icon: ICONS.currency,
      iconWrap: 'border border-crimson-200 bg-crimson-50 text-crimson-700',
      chartColor: 'text-crimson-700',
      values: rev14,
      variant: 'area',
      caption: 'Cumulative revenue · 14d trend',
    },
    {
      label: 'Total Orders',
      value: stats.orders,
      href: '/admin/orders',
      icon: ICONS.bag,
      iconWrap: 'border border-abaca-300 bg-canvas text-charcoal-900',
      chartColor: 'text-ochre-600',
      values: ord14,
      variant: 'line',
      caption: 'All-time orders · 14d trend',
    },
  ];

  const totals = [
    { label: 'Registered Patrons', value: stats.customers, href: '/admin/customers', Icon: Users },
    { label: 'Verified & Pending Artisans', value: stats.artisans, href: '/admin/artisans', Icon: Store },
    { label: 'Craft Listings', value: stats.products, href: '/admin/products', Icon: Package },
  ];

  return (
    <section aria-label="Key platform metrics" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-serif text-lg font-bold text-charcoal-900">Key Metrics</h2>
          <p className="text-xs text-abaca-700">
            Click any card to inspect full details in its section.
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => (
          <Link
            key={c.label}
            href={c.href}
            className="block rounded-2xl border border-abaca-200 bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:border-ochre-400 hover:shadow-md"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold text-abaca-700">{c.label}</p>
                <p className="mt-1 truncate font-sans tabular-nums text-2xl font-bold text-charcoal-900">
                  {c.value}
                </p>
              </div>
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${c.iconWrap}`}
              >
                <Icon path={c.icon} />
              </div>
            </div>
            <div className="mt-2 min-h-5">{c.note}</div>
            <MiniChart values={c.values} variant={c.variant} className={`mt-2 ${c.chartColor}`} />
            <p className="mt-1.5 text-[11px] text-abaca-700">{c.caption}</p>
          </Link>
        ))}
      </div>

      {/* Community Totals Bar */}
      <div className="grid gap-3 sm:grid-cols-3">
        {totals.map(({ label, value, href, Icon: TotalIcon }) => (
          <Link
            key={label}
            href={href}
            className="flex items-center justify-between rounded-xl border border-abaca-200 bg-white px-4 py-3 text-xs shadow-xs transition hover:border-ochre-400 hover:bg-canvas"
          >
            <span className="inline-flex items-center gap-2 font-bold text-charcoal-800">
              <TotalIcon size={15} className="text-ochre-700" aria-hidden="true" />
              <span>{label}</span>
            </span>
            <span className="font-sans tabular-nums text-base font-bold text-crimson-700">{value}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

async function RevenueChartPanel() {
  const days = await getSeries();
  const labels = days.map((d) => dayLabel(d.day));
  const values = days.map((d) => d.revenue);
  const total = values.reduce((s, v) => s + v, 0);
  const peak = Math.max(...values, 0);
  const peakDay = peak > 0 ? labels[values.indexOf(peak)] : null;
  return (
    <Panel
      title="Revenue Trend"
      subtitle="Gross revenue per day, last 14 days (cancelled orders excluded)"
      action={
        <span className="rounded-lg border border-crimson-200 bg-crimson-50 px-2.5 py-1 font-sans tabular-nums text-xs font-bold text-crimson-700">
          {peso(total)}
        </span>
      }
    >
      <AxisChart
        labels={labels}
        series={[{ name: 'Revenue', values, color: '#9E2A2B' }]}
        formatY={(v) =>
          `₱${v >= 1000 ? `${(v / 1000).toFixed(v % 1000 === 0 ? 0 : 1)}k` : Math.round(v)}`
        }
        formatTip={peso}
        ariaLabel="Daily revenue, last 14 days"
      />
      {peakDay && (
        <Insight>
          Total <strong className="font-sans tabular-nums">{peso(total)}</strong> · average{' '}
          <strong className="font-sans tabular-nums">{peso(total / Math.max(days.length, 1))}</strong> per day ·
          peak was <strong>{peakDay}</strong> with <strong className="font-sans tabular-nums">{peso(peak)}</strong>.
        </Insight>
      )}
    </Panel>
  );
}

async function OrdersPerDayPanel() {
  const days = await getSeries();
  const labels = days.map((d) => dayLabel(d.day));
  const values = days.map((d) => d.orders);
  const total = values.reduce((s, v) => s + v, 0);
  const last7 = values.slice(-7).reduce((s, v) => s + v, 0);
  const prev7 = values.slice(0, 7).reduce((s, v) => s + v, 0);
  return (
    <Panel
      title="Orders per Day"
      subtitle="Number of orders placed each day, last 14 days"
      action={
        <span className="rounded-lg border border-ochre-300 bg-ochre-50 px-2.5 py-1 font-sans tabular-nums text-xs font-bold text-ochre-900">
          {total} orders
        </span>
      }
    >
      <AxisChart
        labels={labels}
        series={[{ name: 'Orders', values, color: '#C5832B' }]}
        variant="bars"
        ariaLabel="Orders per day, last 14 days"
      />
      {total > 0 && (
        <Insight>
          <strong className="font-sans tabular-nums">{last7}</strong> orders in the last 7 days compared to{' '}
          <strong className="font-sans tabular-nums">{prev7}</strong> in the 7 days before.
        </Insight>
      )}
    </Panel>
  );
}

async function SignupsPanel() {
  const days = await getSeries();
  const labels = days.map((d) => dayLabel(d.day));
  const customers = days.map((d) => d.customers);
  const artisans = days.map((d) => d.artisans);
  const c = customers.reduce((s, v) => s + v, 0);
  const a = artisans.reduce((s, v) => s + v, 0);
  return (
    <Panel
      title="New Signups"
      subtitle="Patrons vs artisans joining each day, last 14 days"
      action={
        <span className="rounded-lg border border-abaca-300 bg-canvas px-2.5 py-1 font-sans tabular-nums text-xs font-bold text-charcoal-900">
          {c + a} joined
        </span>
      }
    >
      <AxisChart
        labels={labels}
        series={[
          { name: 'Patrons', values: customers, color: '#161B26' },
          { name: 'Artisans', values: artisans, color: '#C5832B' },
        ]}
        variant="bars"
        ariaLabel="Signups per day, patrons and artisans"
      />
      {c + a > 0 && (
        <Insight>
          <strong className="font-sans tabular-nums">{c}</strong> new patrons and{' '}
          <strong className="font-sans tabular-nums">{a}</strong> new artisans joined in the last 14 days.
        </Insight>
      )}
    </Panel>
  );
}

async function StatusPanel() {
  const { statuses } = await getSnapshot();
  const slices = statuses.map((s, i) => ({
    label: s.status.replace(/_/g, ' '),
    value: s.count,
    color: STATUS_COLORS[i % STATUS_COLORS.length],
  }));
  const top = slices[0];
  const total = slices.reduce((s, x) => s + x.value, 0);
  return (
    <Panel
      title="Order Status"
      subtitle="Where all orders currently stand"
      action={
        <Link
          href="/admin/orders"
          className="rounded-lg border border-abaca-300 bg-white px-2.5 py-1 text-xs font-bold text-crimson-700 transition hover:bg-ochre-50"
        >
          View All
        </Link>
      }
    >
      <DonutChart slices={slices} centerLabel="orders" />
      {top && total > 0 && (
        <Insight>
          Most orders are <strong className="capitalize">{top.label}</strong> (
          <strong className="font-sans tabular-nums">{((top.value / total) * 100).toFixed(0)}%</strong>).
        </Insight>
      )}
    </Panel>
  );
}

async function CategoryPanel() {
  const cats = await getCategoryRevenue30d();
  const max = Math.max(...cats.map((c) => c.revenue), 1);
  const COLORS = [
    'bg-crimson-600',
    'bg-ochre-600',
    'bg-charcoal-800',
    'bg-crimson-700',
    'bg-ochre-500',
    'bg-abaca-700',
  ];
  return (
    <Panel title="Sales by Category" subtitle="Revenue per craft category, last 30 days">
      {cats.length === 0 ? (
        <p className="py-6 text-center text-sm text-abaca-700">No sales in the last 30 days.</p>
      ) : (
        <>
          <div className="space-y-3">
            {cats.map((c, i) => (
              <div key={`${c.category}-${i}`}>
                <div className="flex items-baseline justify-between gap-2 text-xs sm:text-sm">
                  <span className="min-w-0 truncate font-semibold text-charcoal-900">
                    {c.category}
                  </span>
                  <span className="shrink-0 text-abaca-700">
                    <strong className="font-sans tabular-nums text-charcoal-900">{peso(c.revenue)}</strong> ·{' '}
                    {c.units} sold
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-ecru">
                  <div
                    className={`h-full rounded-full ${COLORS[i % COLORS.length]}`}
                    style={{ width: `${Math.max((c.revenue / max) * 100, 3)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
          <Insight>
            <strong>{cats[0].category}</strong> is the best-selling category over the last 30 days.
          </Insight>
        </>
      )}
    </Panel>
  );
}

async function PaymentPanel() {
  const pay = await getPaymentSplit30d();
  const slices = pay.map((p, i) => ({
    label: formatPaymentMethod(p.method),
    value: p.count,
    color: PAYMENT_COLORS[i % PAYMENT_COLORS.length],
  }));
  const total = slices.reduce((s, x) => s + x.value, 0);
  return (
    <Panel title="Payment Methods" subtitle="How customers paid, last 30 days">
      <DonutChart slices={slices} centerLabel="orders" />
      {slices[0] && total > 0 && (
        <Insight>
          <strong>{slices[0].label}</strong> is the most used method (
          <strong className="font-sans tabular-nums">{((slices[0].value / total) * 100).toFixed(0)}%</strong>).
        </Insight>
      )}
    </Panel>
  );
}

async function TopProductsPanel() {
  const top = await getTopProducts30d();
  const max = Math.max(...top.map((p) => p.revenue), 1);
  return (
    <Panel
      title="Top Products"
      subtitle="Best sellers by revenue, last 30 days"
      action={
        <Link
          href="/admin/analytics"
          className="rounded-lg border border-abaca-300 bg-white px-2.5 py-1 text-xs font-bold text-crimson-700 transition hover:bg-ochre-50"
        >
          Analytics
        </Link>
      }
    >
      {top.length === 0 ? (
        <p className="py-6 text-center text-sm text-abaca-700">No sales in the last 30 days.</p>
      ) : (
        <div className="space-y-3">
          {top.map((p, i) => (
            <div key={`${p.id ?? 'product'}-${i}`}>
              <div className="flex items-center justify-between gap-3 text-xs sm:text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-ochre-300 bg-ochre-50 font-sans tabular-nums text-[11px] font-bold text-ochre-900">
                    {i + 1}
                  </span>
                  <span className="truncate font-semibold text-charcoal-900">{p.name}</span>
                </span>
                <span className="shrink-0 text-abaca-700">
                  {p.units} · <strong className="font-sans tabular-nums text-crimson-700">{peso(p.revenue)}</strong>
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-ecru">
                <div
                  className="h-full rounded-full bg-ochre-600"
                  style={{ width: `${Math.max((p.revenue / max) * 100, 3)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

async function RecentOrdersPanel() {
  const { recent } = await getSnapshot();
  return (
    <Panel
      title="Latest Orders"
      subtitle="The 5 most recent marketplace orders"
      action={
        <Link
          href="/admin/orders"
          className="rounded-lg border border-abaca-300 bg-white px-2.5 py-1 text-xs font-bold text-crimson-700 transition hover:bg-ochre-50"
        >
          View All
        </Link>
      }
    >
      {recent.length === 0 ? (
        <p className="py-6 text-center text-sm text-abaca-700">No orders yet.</p>
      ) : (
        <div className="divide-y divide-abaca-100">
          {recent.map((o, index) => (
            <div
              key={o.id ?? `recent-order-${index}`}
              className="flex flex-col gap-2 py-3 text-sm first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded border border-abaca-200 bg-canvas px-2 py-0.5 font-sans tabular-nums text-xs font-bold text-charcoal-900">
                    Order #{o.id}
                  </span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-bold capitalize ${formatOrderStatusBadge(
                      o.status
                    )}`}
                  >
                    {o.status.replace(/_/g, ' ')}
                  </span>
                </div>
                <p className="text-xs text-abaca-700">{formatPaymentMethod(o.method)}</p>
              </div>
              <div className="flex items-center justify-between gap-2 sm:shrink-0 sm:flex-col sm:items-end">
                <div className="font-sans tabular-nums text-sm font-bold text-crimson-700">{peso(o.total)}</div>
                <div className="text-[11px] text-abaca-700">
                  {new Date(o.createdAt).toLocaleDateString('en-PH', { timeZone: 'Asia/Manila' })}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

async function ActivityPanel() {
  const logs = await getLogs();
  return (
    <Panel
      title="Recent Activity"
      subtitle="Latest actions on the platform"
      action={
        <Link
          href="/admin/activity"
          className="rounded-lg border border-abaca-300 bg-white px-2.5 py-1 text-xs font-bold text-crimson-700 transition hover:bg-ochre-50"
        >
          All Logs
        </Link>
      }
    >
      {logs.length === 0 ? (
        <p className="py-6 text-center text-sm text-abaca-700">No activity yet.</p>
      ) : (
        <div className="divide-y divide-abaca-100">
          {logs.map((l) => (
            <div
              key={l.id}
              className="flex flex-col gap-1 py-3 text-xs first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between sm:gap-3"
            >
              <div className="min-w-0 break-words">
                <span className="inline-flex items-center gap-1.5 font-bold text-charcoal-900">
                  <Activity size={12} className="text-ochre-700" aria-hidden="true" />
                  <span>{l.user_name}</span>
                </span>
                <span className="ml-2 text-charcoal-600">{l.description}</span>
              </div>
              <span className="text-[11px] text-abaca-700 sm:shrink-0 sm:text-right">
                {new Date(l.created_at).toLocaleString('en-PH', { timeZone: 'Asia/Manila' })}
              </span>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

export default function AdminDashboard() {
  return (
    <div className="mx-auto w-full max-w-6xl font-sans">
      {/* DASHBOARD HEADER */}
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
              <LayoutDashboard size={15} aria-hidden="true" />
              Administration
            </p>

            <h1 className="mt-3 font-serif text-3xl font-bold leading-tight sm:text-4xl">
              Platform Overview
            </h1>

            <p className="mt-3 text-sm leading-6 text-white/75 sm:text-base">
              Monitor marketplace performance, review important activities,
              and keep track of your platform operations.
            </p>
          </div>

          <div className="rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-sm font-semibold text-ochre-100">
            Dashboard Analytics
          </div>
        </div>
      </header>

      {/* DASHBOARD CONTENT */}
      <div className="mt-6">
        <Suspense fallback={<Skeleton className="h-24" />}>
          <AttentionSection />
        </Suspense>
      </div>

      <div className="mt-6">
        <Suspense
          fallback={
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-44" />
              ))}
            </div>
          }
        >
          <KpiSection />
        </Suspense>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Suspense fallback={<Skeleton className="h-80" />}>
            <RevenueChartPanel />
          </Suspense>
        </div>

        <Suspense fallback={<Skeleton className="h-80" />}>
          <StatusPanel />
        </Suspense>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Suspense fallback={<Skeleton className="h-80" />}>
          <OrdersPerDayPanel />
        </Suspense>

        <Suspense fallback={<Skeleton className="h-80" />}>
          <SignupsPanel />
        </Suspense>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <Suspense fallback={<Skeleton className="h-72" />}>
          <CategoryPanel />
        </Suspense>

        <Suspense fallback={<Skeleton className="h-72" />}>
          <PaymentPanel />
        </Suspense>

        <Suspense fallback={<Skeleton className="h-72" />}>
          <TopProductsPanel />
        </Suspense>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Suspense fallback={<Skeleton className="h-64" />}>
          <RecentOrdersPanel />
        </Suspense>

        <Suspense fallback={<Skeleton className="h-64" />}>
          <ActivityPanel />
        </Suspense>
      </div>
    </div>
  );
}
