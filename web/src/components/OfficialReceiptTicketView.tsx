import Link from 'next/link';
import {
  ArrowLeft,
  Banknote,
  CalendarDays,
  CheckCircle2,
  Clock3,
  CreditCard,
  Mail,
  MapPin,
  Navigation,
  Package,
  Palette,
  ReceiptText,
  ShieldCheck,
  Ticket,
  UserRound,
} from 'lucide-react';
import type { Order, OrderItem } from '@/lib/types';
import PrintReceiptButton from '@/app/order/success/[orderId]/PrintReceiptButton';
import ExperienceMap from '@/app/customer/browse/[id]/ExperienceMap';

// ---------------------------------------------------------------------------
// Types & Formatting Helpers
// ---------------------------------------------------------------------------

export interface OfficialReceiptTicketViewProps {
  order: Order;
  items: OrderItem[];
  customer: {
    name: string;
    email: string;
  };
  platform?: {
    name?: string;
    contactEmail?: string;
    contactPhone?: string;
    location?: string;
  };
  artisanMap?: Record<
    number,
    { name: string; business_name: string | null; phone: string | null; email: string | null }
  >;
  productMap?: Record<
    number,
    {
      tutorial_title?: string | null;
      tutorial_location?: string | null;
      tutorial_lat?: number | null;
      tutorial_lng?: number | null;
      image_path?: string | null;
    }
  >;
  showCelebration?: boolean;
}

const ARIAL_FONT_STYLE = { fontFamily: 'Arial, var(--font-sans), sans-serif' };

function formatLongDate(value?: string | null): string {
  if (!value) return 'Confirmed Reservation';
  const parsed = new Date(`${value}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatTime12h(value?: string | null): string {
  if (!value) return '';
  const trimmed = value.trim();
  if (/[ap]m/i.test(trimmed)) return trimmed;
  const match = /^(\d{1,2}):(\d{2})/.exec(trimmed);
  if (!match) return trimmed;
  const hour24 = Number(match[1]);
  const minute = match[2];
  if (Number.isNaN(hour24)) return trimmed;
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${minute} ${period}`;
}

function getPaymentMethodLabel(method: string): string {
  switch (method) {
    case 'gcash':
      return 'GCash';
    case 'free':
      return 'Free Workshop Registration';
    case 'cash_on_delivery':
      return 'Cash on Delivery';
    default:
      return method.replace(/_/g, ' ');
  }
}

function getPaymentStatusInfo(order: Order): { label: string; badgeClass: string; isPaid: boolean } {
  if (order.status === 'cancelled') {
    return {
      label: 'Cancelled',
      badgeClass: 'border-red-200 bg-red-50 text-red-700',
      isPaid: false,
    };
  }
  if (order.status === 'awaiting_payment') {
    return {
      label: 'Awaiting Payment',
      badgeClass: 'border-crimson-200 bg-crimson-50 text-crimson-700',
      isPaid: false,
    };
  }
  if (order.payment_method === 'free' || Number(order.total_amount) === 0) {
    return {
      label: 'Paid (Free)',
      badgeClass: 'border-ochre-300 bg-ochre-50 text-ochre-900',
      isPaid: true,
    };
  }
  if (order.payment_method === 'cash_on_delivery') {
    const settled = order.status === 'delivered' || order.status === 'completed';
    return {
      label: settled ? 'Paid' : 'Pay on Delivery',
      badgeClass: settled
        ? 'border-ochre-300 bg-ochre-50 text-ochre-900'
        : 'border-abaca-300 bg-canvas text-charcoal-800',
      isPaid: settled,
    };
  }
  return {
    label: 'Paid',
    badgeClass: 'border-ochre-300 bg-ochre-50 text-ochre-900',
    isPaid: true,
  };
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function OfficialReceiptTicketView({
  order,
  items,
  customer,
  platform,
  artisanMap = {},
  productMap = {},
  showCelebration = false,
}: OfficialReceiptTicketViewProps) {
  const createdDate = new Date(order.created_at);
  const year = Number.isNaN(createdDate.getTime()) ? new Date().getFullYear() : createdDate.getFullYear();

  const formattedDateTime = createdDate.toLocaleString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

  const receiptNumber = `CM-${year}-${String(order.id).padStart(6, '0')}`;
  const orderNumber = `ORD-${String(order.id).padStart(5, '0')}`;
  const bookingBaseNumber = `BK-${year}-${String(order.id).padStart(5, '0')}`;

  const platformName = platform?.name || 'Cultural Marketplace';
  const platformEmail = platform?.contactEmail || 'admin@culturalmarketplace.com';
  const platformLocation = platform?.location || 'Agusan del Sur, Philippines';

  const workshopItems = items.filter((i) => i.purchase_type === 'workshop' || i.ticket_code);
  const hasWorkshop = workshopItems.length > 0;
  const hasPhysicalCraft = items.some((i) => i.purchase_type === 'product');

  const itemsSubtotal = items.reduce((sum, item) => sum + Number(item.price) * item.quantity, 0);
  const totalAmount = Number(order.total_amount);
  const shippingFee = Math.max(0, totalAmount - itemsSubtotal);
  const discountAmount = 0;
  const otherCharges = 0;

  const paymentMethodLabel = getPaymentMethodLabel(order.payment_method);
  const paymentStatus = getPaymentStatusInfo(order);

  return (
    <div className="space-y-6 print:space-y-4" style={ARIAL_FONT_STYLE}>
      {/* 1. Header Navigation or Celebration Banner */}
      {showCelebration ? (
        <div className="overflow-hidden rounded-2xl border border-abaca-200 border-t-4 border-t-crimson-700 bg-white p-6 text-center shadow-sm print:hidden sm:p-8">
          <CheckCircle2 className="mx-auto h-12 w-12 text-ochre-600" aria-hidden="true" />
          <p className="mt-3 text-xs font-bold uppercase tracking-[0.18em] text-ochre-700">
            Order Confirmation
          </p>
          <h1 className="mt-1 font-sculpted text-2xl font-bold text-charcoal-900 sm:text-3xl">
            {hasWorkshop ? 'Booking & Order Confirmed' : 'Order Confirmed Successfully'}
          </h1>
          <p className="mx-auto mt-2 max-w-2xl text-sm leading-relaxed text-charcoal-500">
            Thank you, <b className="text-charcoal-900">{customer.name}</b>. Your official receipt
            {hasWorkshop ? ' and tutorial booking receipt are' : ' is'} ready below.
          </p>

          <div
            role="group"
            aria-label="Order actions"
            className="mt-5 flex min-w-0 flex-wrap justify-center gap-2"
          >
            <PrintReceiptButton />
            {order.status === 'awaiting_payment' && order.payment_method === 'gcash' && (
              <Link
                className="btn-secondary min-h-10 shrink-0 whitespace-nowrap !px-3.5 !py-2 !text-xs"
                href={`/payment/gcash/${order.id}`}
              >
                Complete GCash Payment
              </Link>
            )}
            <Link
              className="btn-primary min-h-10 shrink-0 whitespace-nowrap !px-3.5 !py-2 !text-xs"
              href="/customer/account/orders"
            >
              View My Orders
            </Link>
            {hasWorkshop && (
              <Link
                className="btn-outline min-h-10 shrink-0 whitespace-nowrap !border-ochre-400 !px-3.5 !py-2 !text-xs !font-bold !text-ochre-900 hover:bg-ochre-50"
                href="/customer/account/bookings"
              >
                View My Bookings
              </Link>
            )}
            <Link
              className="btn-outline min-h-10 shrink-0 whitespace-nowrap !px-3.5 !py-2 !text-xs"
              href="/customer/browse"
            >
              Keep Shopping
            </Link>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-abaca-200 pb-4 print:hidden">
          <div className="flex items-center gap-2 text-xs text-charcoal-500 sm:text-sm">
            <Link
              href="/customer/account/orders"
              className="inline-flex items-center gap-1 font-bold text-charcoal-800 transition hover:text-crimson-700"
            >
              <ArrowLeft size={14} aria-hidden="true" />
              <span>My Orders</span>
            </Link>
            <span className="text-abaca-300">/</span>
            {hasWorkshop && (
              <>
                <Link
                  href="/customer/account/bookings"
                  className="font-bold text-charcoal-800 transition hover:text-crimson-700"
                >
                  My Bookings
                </Link>
                <span className="text-abaca-300">/</span>
              </>
            )}
            <span className="font-bold text-charcoal-900">Official Receipt</span>
          </div>
          <PrintReceiptButton />
        </div>
      )}

      {/* 2. Official Order Receipt */}
      <article className="overflow-hidden rounded-2xl border border-abaca-300 bg-white shadow-md print:border-stone-300 print:shadow-none">
        {/* Heritage Ribbon */}
        <div className="h-2 w-full bg-gradient-to-r from-crimson-700 via-ochre-600 to-charcoal-900" />

        <div className="p-5 sm:p-8 print:p-5">
          {/* A. Platform Information & Receipt Information */}
          <div className="flex flex-col justify-between gap-5 border-b border-abaca-200 pb-5 sm:flex-row sm:items-start print:flex-row">
            {/* Platform Information */}
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/cultural-marketplace-logo.png"
                  alt={`${platformName} Logo`}
                  className="h-11 w-auto max-w-[54px] object-contain print:h-10"
                />
                <div className="leading-tight">
                  <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">
                    <span className="text-[#8B0000]">Cultural</span>{' '}
                    <span className="text-[#C5832B]">Marketplace</span>
                  </h2>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-crimson-700">
                    Agusan del Sur Indigenous Crafts &amp; Experiences
                  </p>
                </div>
              </div>

              <div className="space-y-0.5 text-xs text-charcoal-500">
                <p className="font-semibold text-charcoal-700">{platformName}</p>
                <p className="inline-flex items-center gap-1.5">
                  <Mail size={12} className="text-ochre-700" aria-hidden="true" />
                  <span>{platformEmail}</span>
                </p>
                <p className="flex items-center gap-1.5">
                  <MapPin size={12} className="text-ochre-700" aria-hidden="true" />
                  <span>{platformLocation}</span>
                </p>
              </div>
            </div>

            {/* Receipt Information */}
            <div className="rounded-xl border border-abaca-200 bg-canvas p-3.5 text-left sm:min-w-[235px] sm:text-right">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-ochre-300 bg-ochre-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-ochre-900">
                <ReceiptText size={11} aria-hidden="true" />
                <span>Official Order Receipt</span>
              </span>
              <dl className="mt-2.5 space-y-1 text-xs">
                <div className="flex justify-between gap-4 sm:justify-end">
                  <dt className="text-abaca-700">Receipt No.:</dt>
                  <dd className="font-sans tabular-nums font-bold text-charcoal-900">{receiptNumber}</dd>
                </div>
                <div className="flex justify-between gap-4 sm:justify-end">
                  <dt className="text-abaca-700">Order No.:</dt>
                  <dd className="font-sans tabular-nums font-bold text-charcoal-900">
                    {orderNumber} (#{order.id})
                  </dd>
                </div>
                <div className="flex justify-between gap-4 sm:justify-end">
                  <dt className="text-abaca-700">Date &amp; Time:</dt>
                  <dd className="font-semibold text-charcoal-800">{formattedDateTime}</dd>
                </div>
              </dl>
            </div>
          </div>

          {/* B. Customer Information & Payment Information */}
          <div className="grid grid-cols-1 gap-5 border-b border-abaca-200 py-5 sm:grid-cols-2 print:grid-cols-2 print:py-4">
            {/* Customer Information */}
            <div className="space-y-2">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-abaca-700">
                Customer Information
              </h3>
              <div className="rounded-xl border border-abaca-200 bg-canvas p-3.5 text-xs space-y-1.5">
                <p className="text-sm font-bold text-charcoal-900">{customer.name}</p>
                <p className="text-charcoal-600">{customer.email}</p>
                <div className="border-t border-abaca-200 pt-2">
                  <p className="flex items-center gap-1 font-bold text-charcoal-800">
                    <Package size={13} className="text-ochre-700" aria-hidden="true" />
                    <span>{hasPhysicalCraft ? 'Delivery Address' : 'Fulfillment Address'}</span>
                  </p>
                  {order.shipping_address ? (
                    <p className="mt-1 whitespace-pre-line leading-relaxed text-charcoal-600">
                      {order.shipping_address}
                    </p>
                  ) : (
                    <p className="mt-1 italic text-abaca-700">
                      Digital Cultural Workshop Booking (No physical shipping required)
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Payment Information */}
            <div className="space-y-2">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-abaca-700">
                Payment Information
              </h3>
              <div className="rounded-xl border border-abaca-200 bg-canvas p-3.5 text-xs space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-abaca-700">Payment Method</span>
                  <span className="inline-flex items-center gap-1.5 font-bold text-charcoal-900">
                    {order.payment_method === 'gcash' ? (
                      <CreditCard size={14} className="text-crimson-700" aria-hidden="true" />
                    ) : (
                      <Banknote size={14} className="text-ochre-700" aria-hidden="true" />
                    )}
                    <span>{paymentMethodLabel}</span>
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-abaca-700">Transaction Reference</span>
                  <span className="font-sans tabular-nums font-bold text-charcoal-900">
                    {order.payment_reference ||
                      (order.payment_method === 'free' ? 'FREE-PASS' : 'Pending Authorization')}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-abaca-700">Payment Status</span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${paymentStatus.badgeClass}`}
                  >
                    {paymentStatus.label}
                  </span>
                </div>

                {order.notes && (
                  <div className="border-t border-abaca-200 pt-2">
                    <p className="text-[11px] font-bold text-abaca-700">Order Notes</p>
                    <p className="mt-0.5 italic text-charcoal-700">&ldquo;{order.notes}&rdquo;</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* C. Product & Booking Item Details */}
          <div className="py-5 print:py-4">
            <h3 className="mb-3 text-[11px] font-bold uppercase tracking-wider text-abaca-700">
              Product &amp; Item Details
            </h3>

            <div className="overflow-x-auto rounded-xl border border-abaca-200">
              <table className="w-full min-w-[540px] border-collapse text-left text-xs sm:text-sm print:min-w-0">
                <thead>
                  <tr className="border-b border-abaca-200 bg-canvas text-[11px] font-bold uppercase tracking-wider text-abaca-700">
                    <th className="px-3.5 py-2.5">Product / Experience</th>
                    <th className="px-3.5 py-2.5">Artisan</th>
                    <th className="px-3 py-2.5 text-center">Qty</th>
                    <th className="px-3.5 py-2.5 text-right">Unit Price</th>
                    <th className="px-3.5 py-2.5 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-abaca-100">
                  {items.map((item) => {
                    const lineSubtotal = Number(item.price) * item.quantity;
                    const isWorkshop = item.purchase_type === 'workshop';
                    const artisan = artisanMap[item.artisan_id];
                    const artisanDisplayName =
                      artisan?.business_name || artisan?.name || 'Master Artisan';

                    return (
                      <tr key={item.id} className="align-top">
                        <td className="px-3.5 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-bold text-charcoal-900">{item.product_name}</p>
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                                isWorkshop
                                  ? 'border-ochre-300 bg-ochre-50 text-ochre-900'
                                  : 'border-abaca-200 bg-canvas text-charcoal-700'
                              }`}
                            >
                              {isWorkshop ? 'Tutorial / Workshop' : 'Handcrafted Product'}
                            </span>
                          </div>

                          {item.selected_variant && (
                            <p className="mt-1 flex items-center gap-1 text-xs text-charcoal-600">
                              <Palette size={12} className="text-ochre-700" aria-hidden="true" />
                              <span>{item.selected_variant}</span>
                            </p>
                          )}

                          {isWorkshop && (item.ticket_code || item.selected_session || item.attendee_name) && (
                            <div className="mt-1.5 space-y-0.5 rounded-lg border border-ochre-200 bg-ochre-50/70 px-2.5 py-2 text-[11px] text-charcoal-800">
                              {item.ticket_code && (
                                <p className="font-sans tabular-nums font-bold text-crimson-700">
                                  Pass Code: {item.ticket_code}
                                </p>
                              )}
                              {item.selected_session && (
                                <p>
                                  Session: {formatLongDate(item.selected_session.date)} (
                                  {formatTime12h(item.selected_session.time_start)} –{' '}
                                  {formatTime12h(item.selected_session.time_end)})
                                </p>
                              )}
                              {item.attendee_name && (
                                <p>Participant(s): {item.attendee_name}</p>
                              )}
                            </div>
                          )}
                        </td>

                        <td className="px-3.5 py-3 text-xs font-medium text-charcoal-700">
                          <p className="font-semibold text-charcoal-900">{artisanDisplayName}</p>
                          {artisan?.business_name && artisan?.name && artisan.business_name !== artisan.name && (
                            <p className="text-[11px] text-abaca-700">{artisan.name}</p>
                          )}
                        </td>

                        <td className="px-3 py-3 text-center font-semibold text-charcoal-800">
                          {item.quantity}
                        </td>

                        <td className="px-3.5 py-3 text-right font-sans tabular-nums text-charcoal-800">
                          ₱{Number(item.price).toFixed(2)}
                        </td>

                        <td className="px-3.5 py-3 text-right font-sans tabular-nums font-bold text-charcoal-900">
                          ₱{lineSubtotal.toFixed(2)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* D. Additional Charges & Payment Summary */}
          <div className="flex flex-col items-stretch justify-between gap-4 border-t border-abaca-200 pt-5 sm:flex-row sm:items-end print:flex-row print:pt-3">
            <div className="rounded-xl border border-abaca-200 bg-canvas p-3.5 text-xs text-charcoal-600 sm:max-w-xs">
              <p className="flex items-center gap-1.5 font-bold text-charcoal-900">
                <ShieldCheck size={14} className="text-ochre-700" aria-hidden="true" />
                <span>Verified Marketplace Record</span>
              </p>
              <p className="mt-1 leading-relaxed text-[11px] text-abaca-700">
                This receipt serves as your official proof of exchange with {platformName}. Keep your
                order number ({orderNumber}) for support or tracking inquiries.
              </p>
            </div>

            <div className="w-full space-y-2 rounded-xl border border-abaca-200 bg-canvas p-4 text-xs sm:w-80">
              <p className="text-[11px] font-bold uppercase tracking-wider text-abaca-700">
                Additional Charges &amp; Payment Summary
              </p>

              <div className="flex justify-between text-charcoal-600">
                <span>Items Subtotal</span>
                <span className="font-sans tabular-nums font-semibold text-charcoal-900">
                  ₱{itemsSubtotal.toFixed(2)}
                </span>
              </div>

              <div className="flex justify-between text-charcoal-600">
                <span>Shipping Fee</span>
                <span className="font-sans tabular-nums font-semibold text-charcoal-800">
                  {shippingFee > 0 ? `₱${shippingFee.toFixed(2)}` : '₱0.00 (Free)'}
                </span>
              </div>

              <div className="flex justify-between text-charcoal-600">
                <span>Discounts</span>
                <span className="font-sans tabular-nums text-charcoal-800">-₱{discountAmount.toFixed(2)}</span>
              </div>

              <div className="flex justify-between text-charcoal-600">
                <span>Other Applicable Charges</span>
                <span className="font-sans tabular-nums text-charcoal-800">₱{otherCharges.toFixed(2)}</span>
              </div>

              <div className="flex items-baseline justify-between border-t border-abaca-300 pt-2.5">
                <span className="text-sm font-bold text-charcoal-900">
                  {paymentStatus.isPaid ? 'Total Amount Paid' : 'Total Amount Due'}
                </span>
                <span className="font-sans tabular-nums text-xl font-bold text-crimson-700">
                  ₱{totalAmount.toFixed(2)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </article>

      {/* 3. Tutorial Booking Receipt (Displayed whenever the order includes a Workshop / Tutorial) */}
      {hasWorkshop && (
        <section className="space-y-5">
          {workshopItems.map((item, idx) => {
            const artisan = artisanMap[item.artisan_id];
            const product = productMap[item.product_id];
            const tutorialName = product?.tutorial_title || item.product_name;
            const artisanName = artisan?.name || artisan?.business_name || 'Master Artisan';
            const venue =
              item.selected_session?.location ||
              product?.tutorial_location ||
              'Cultural Workshop Studio, Agusan del Sur';

            const sessionDateLabel = formatLongDate(item.selected_session?.date);
            const sessionTimeLabel =
              item.selected_session?.time_start && item.selected_session?.time_end
                ? `${formatTime12h(item.selected_session.time_start)} – ${formatTime12h(
                    item.selected_session.time_end
                  )}`
                : 'Schedule confirmed by artisan';

            const bookingReceiptCode =
              workshopItems.length > 1 ? `${bookingBaseNumber}-${idx + 1}` : bookingBaseNumber;
            const participantsLabel = item.attendee_name
              ? `${item.attendee_name} (${item.quantity} ${item.quantity === 1 ? 'participant' : 'participants'})`
              : `${customer.name} (${item.quantity} ${item.quantity === 1 ? 'participant' : 'participants'})`;

            const unitFee = Number(item.price);
            const lineTotal = unitFee * item.quantity;

            return (
              <div
                key={item.id || idx}
                id={`ticket-${item.id}`}
                className="overflow-hidden rounded-2xl border-2 border-ochre-400 bg-white shadow-md print:break-inside-avoid print:border-stone-400 print:shadow-none"
              >
                {/* Header Banner matching requested structure */}
                <div className="bg-gradient-to-r from-charcoal-950 via-crimson-900 to-charcoal-900 px-6 py-5 text-white">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-ochre-300">
                        {platformName.toUpperCase()}
                      </p>
                      <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-ochre-200">
                        <CheckCircle2 size={12} aria-hidden="true" />
                        <span>
                          {paymentStatus.isPaid ? 'BOOKING CONFIRMED' : 'BOOKING RESERVED'}
                        </span>
                      </div>
                      <h2 className="pt-1 font-sculpted text-xl font-bold tracking-wide text-white sm:text-2xl">
                        TUTORIAL BOOKING RECEIPT
                      </h2>
                    </div>

                    <div className="rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-left sm:text-right">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-ochre-200">
                        Booking Receipt No.
                      </p>
                      <p className="mt-0.5 font-sans tabular-nums text-base font-bold text-white">
                        {bookingReceiptCode}
                      </p>
                      {item.ticket_code && (
                        <p className="mt-0.5 font-sans tabular-nums text-[11px] text-ochre-200">
                          Pass: {item.ticket_code}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Core Receipt Body */}
                <div className="space-y-6 p-6">
                  {/* BOOKING DETAILS + PAYMENT DETAILS */}
                  <div className="grid grid-cols-1 gap-6 md:grid-cols-2 print:grid-cols-2">
                    {/* BOOKING DETAILS */}
                    <div className="rounded-xl border border-abaca-200 bg-canvas p-4">
                      <h3 className="flex items-center gap-1.5 border-b border-abaca-200 pb-2 text-xs font-bold uppercase tracking-wider text-crimson-700">
                        <Ticket size={14} aria-hidden="true" />
                        <span>BOOKING DETAILS</span>
                      </h3>

                      <dl className="mt-3 space-y-2.5 text-xs sm:text-sm">
                        <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between sm:gap-3">
                          <dt className="font-semibold text-abaca-700">Tutorial</dt>
                          <dd className="font-bold text-charcoal-900 sm:text-right">
                            {tutorialName}
                          </dd>
                        </div>

                        <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between sm:gap-3">
                          <dt className="font-semibold text-abaca-700">Artisan</dt>
                          <dd className="font-bold text-charcoal-900 sm:text-right">
                            {artisanName}
                            {artisan?.business_name && artisan.business_name !== artisanName && (
                              <span className="block text-[11px] font-normal text-abaca-700">
                                {artisan.business_name}
                              </span>
                            )}
                          </dd>
                        </div>

                        <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between sm:gap-3">
                          <dt className="inline-flex items-center gap-1 font-semibold text-abaca-700">
                            <CalendarDays size={13} className="text-ochre-700" aria-hidden="true" />
                            <span>Session date</span>
                          </dt>
                          <dd className="font-bold text-charcoal-900 sm:text-right">
                            {sessionDateLabel}
                          </dd>
                        </div>

                        <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between sm:gap-3">
                          <dt className="inline-flex items-center gap-1 font-semibold text-abaca-700">
                            <Clock3 size={13} className="text-ochre-700" aria-hidden="true" />
                            <span>Time</span>
                          </dt>
                          <dd className="font-bold text-charcoal-900 sm:text-right">
                            {sessionTimeLabel}
                          </dd>
                        </div>

                        <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between sm:gap-3">
                          <dt className="inline-flex items-center gap-1 font-semibold text-abaca-700">
                            <UserRound size={13} className="text-ochre-700" aria-hidden="true" />
                            <span>Participants</span>
                          </dt>
                          <dd className="font-bold text-charcoal-900 sm:text-right">
                            {participantsLabel}
                          </dd>
                        </div>

                        <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between sm:gap-3">
                          <dt className="inline-flex items-center gap-1 font-semibold text-abaca-700">
                            <MapPin size={13} className="text-ochre-700" aria-hidden="true" />
                            <span>Venue</span>
                          </dt>
                          <dd className="font-bold text-charcoal-900 sm:text-right">{venue}</dd>
                        </div>
                      </dl>
                    </div>

                    {/* PAYMENT DETAILS */}
                    <div className="flex flex-col justify-between rounded-xl border border-abaca-200 bg-canvas p-4">
                      <div>
                        <h3 className="flex items-center gap-1.5 border-b border-abaca-200 pb-2 text-xs font-bold uppercase tracking-wider text-crimson-700">
                          <CreditCard size={14} aria-hidden="true" />
                          <span>PAYMENT DETAILS</span>
                        </h3>

                        <dl className="mt-3 space-y-2.5 text-xs sm:text-sm">
                          <div className="flex justify-between gap-3">
                            <dt className="font-semibold text-abaca-700">Tutorial fee</dt>
                            <dd className="font-sans tabular-nums font-bold text-charcoal-900">
                              ₱{unitFee.toFixed(2)} × {item.quantity}
                            </dd>
                          </div>

                          <div className="flex justify-between gap-3 border-t border-abaca-200 pt-2">
                            <dt className="font-bold text-charcoal-900">
                              {paymentStatus.isPaid ? 'Total paid' : 'Total due'}
                            </dt>
                            <dd className="font-sans tabular-nums text-base font-bold text-crimson-700">
                              ₱{lineTotal.toFixed(2)}
                            </dd>
                          </div>

                          <div className="flex justify-between gap-3">
                            <dt className="font-semibold text-abaca-700">Payment method</dt>
                            <dd className="font-bold text-charcoal-900">{paymentMethodLabel}</dd>
                          </div>

                          <div className="flex items-center justify-between gap-3">
                            <dt className="font-semibold text-abaca-700">Payment status</dt>
                            <dd>
                              <span
                                className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${paymentStatus.badgeClass}`}
                              >
                                {paymentStatus.label}
                              </span>
                            </dd>
                          </div>

                          {order.payment_reference && (
                            <div className="flex justify-between gap-3">
                              <dt className="font-semibold text-abaca-700">Reference</dt>
                              <dd className="font-sans tabular-nums text-xs font-bold text-charcoal-800">
                                {order.payment_reference}
                              </dd>
                            </div>
                          )}
                        </dl>
                      </div>

                      {artisan?.phone && (
                        <p className="mt-4 border-t border-abaca-200 pt-2.5 text-[11px] text-abaca-700">
                          Artisan Contact: <span className="font-bold text-charcoal-800">{artisan.phone}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  {/* IMPORTANT REMINDERS */}
                  <div className="rounded-xl border border-ochre-300 bg-ochre-50/75 p-4">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-ochre-900">
                      IMPORTANT REMINDERS
                    </h3>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-charcoal-800 sm:text-sm">
                      <li>Arrive 15 minutes before the session.</li>
                      <li>Wear comfortable clothing.</li>
                      <li>All tutorial materials are provided.</li>
                    </ul>
                  </div>

                  {/* Live Venue Map Pathfinding (Screen only) */}
                  <div className="space-y-2 pt-1 print:hidden">
                    <div className="flex items-center justify-between">
                      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-charcoal-800">
                        <Navigation size={14} className="text-ochre-700" aria-hidden="true" />
                        <span>Live Studio Pathfinding &amp; GPS Navigation</span>
                      </p>
                      <span className="text-[11px] text-abaca-700">Agusan del Sur Interactive Map</span>
                    </div>

                    <ExperienceMap
                      lat={product?.tutorial_lat ?? 8.5085}
                      lng={product?.tutorial_lng ?? 125.9789}
                      locationName={venue}
                      artisanPhone={artisan?.phone ?? undefined}
                    />
                  </div>
                </div>

                {/* Footer Thank-You Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-abaca-300 bg-canvas px-6 py-3 text-xs">
                  <span className="font-bold text-crimson-700">
                    Thank you for joining our cultural experience!
                  </span>
                  <span className="font-sans tabular-nums font-semibold text-charcoal-700">
                    {bookingReceiptCode}
                    {item.ticket_code ? ` · ${item.ticket_code}` : ''}
                  </span>
                </div>
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
