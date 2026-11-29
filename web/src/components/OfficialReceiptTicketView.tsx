import Link from 'next/link';
import {
  ArrowLeft,
  Banknote,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  MapPin,
  Navigation,
  Package,
  Palette,
  Ticket,
  UserRound,
} from 'lucide-react';
import type { Order, OrderItem } from '@/lib/types';
import PrintReceiptButton from '@/app/order/success/[orderId]/PrintReceiptButton';
import ExperienceMap from '@/app/customer/browse/[id]/ExperienceMap';

export interface OfficialReceiptTicketViewProps {
  order: Order;
  items: OrderItem[];
  customer: {
    name: string;
    email: string;
  };
  artisanMap?: Record<number, { name: string; business_name: string | null; phone: string | null; email: string | null }>;
  productMap?: Record<number, { tutorial_location?: string | null; tutorial_lat?: number | null; tutorial_lng?: number | null; image_path?: string | null }>;
  showCelebration?: boolean;
}

export default function OfficialReceiptTicketView({
  order,
  items,
  customer,
  artisanMap = {},
  productMap = {},
  showCelebration = false,
}: OfficialReceiptTicketViewProps) {
  const formattedDate = new Date(order.created_at).toLocaleString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

  const receiptNumber = `CM-${new Date(order.created_at).getFullYear()}-${String(order.id).padStart(6, '0')}`;
  const workshopItems = items.filter((i) => i.purchase_type === 'workshop' || i.ticket_code);
  const hasWorkshop = workshopItems.length > 0;

  return (
    <div className="space-y-6 font-sans print:space-y-0">
      {/* 1. Header Navigation or Celebration Banner */}
      {showCelebration ? (
        <div className="card overflow-hidden border-abaca-200 border-t-4 border-t-crimson-700 bg-white p-6 text-center shadow-sm print:hidden sm:p-8">
          <CheckCircle2 className="mx-auto h-12 w-12 text-ochre-600" aria-hidden="true" />
          <p className="mt-3 text-xs font-bold uppercase tracking-[0.18em] text-ochre-700">
            Order confirmation
          </p>
          <h1 className="mt-1 font-sans text-2xl font-bold text-charcoal-900 sm:text-3xl">
            {hasWorkshop ? 'Booking and order confirmed' : 'Order confirmed successfully'}
          </h1>
          <p className="mx-auto mt-2 max-w-2xl text-sm leading-relaxed text-stone-600">
            Thank you, <b className="text-charcoal-900">{customer.name}</b>. Your order details, printable receipt, and tickets are available below.
          </p>

          <div role="group" aria-label="Order actions" className="mt-5 flex min-w-0 flex-nowrap justify-start gap-2 overflow-x-auto pb-1 sm:justify-center">
            <PrintReceiptButton />
            <Link className="btn-primary min-h-10 shrink-0 whitespace-nowrap !px-3 !py-2 !text-xs" href="/customer/account/orders">
              View My Orders
            </Link>
            {hasWorkshop && (
              <Link className="btn-outline min-h-10 shrink-0 whitespace-nowrap !border-ochre-400 !px-3 !py-2 !text-xs !font-semibold !text-ochre-900 hover:bg-ochre-50" href="/customer/account/bookings">
                View My Bookings
              </Link>
            )}
            <Link className="btn-outline min-h-10 shrink-0 whitespace-nowrap !px-3 !py-2 !text-xs" href="/customer/browse">
              Keep Shopping
            </Link>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden border-b border-stone-200 pb-4">
          <div className="flex items-center gap-2 text-sm text-stone-600">
            <Link href="/customer/account/orders" className="inline-flex items-center gap-1 font-semibold transition hover:text-brand-700">
              <ArrowLeft size={14} aria-hidden="true" />
              My Orders
            </Link>
            <span className="text-stone-300">/</span>
            {hasWorkshop && (
              <>
                <Link href="/customer/account/bookings" className="hover:text-brand-700 font-semibold transition">
                  My Bookings
                </Link>
                <span className="text-stone-300">/</span>
              </>
            )}
            <span className="text-stone-800 font-bold">Receipt & Admission Ticket</span>
          </div>
          <PrintReceiptButton />
        </div>
      )}

      {/* 2. Official Customer Receipt */}
      <div className="card p-5 sm:p-8 print:break-inside-avoid print:shadow-none print:border-none print:m-0 print:p-2 bg-white border border-abaca-300 shadow-md relative overflow-hidden">
        {/* Receipt Header */}
        <div className="flex flex-wrap items-start justify-between border-b-2 border-charcoal-900/10 pb-5 gap-4 print:gap-2 print:pb-2">
          <div>
            {/* OFFICIAL LOGO + BRAND NAME */}
    <div className="flex items-center gap-2">
      <img
        src="/images/cultural-marketplace-logo.png"
        alt="Cultural Marketplace Logo"
        className="h-10 w-auto max-w-[48px] object-contain print:h-9"
      />

      <div className="flex min-w-0 flex-col justify-center leading-tight">
        <h2 className="font-sans text-xl font-extrabold tracking-tight sm:text-2xl print:text-xl">
          <span className="text-[#8B0000]">Cultural</span>{' '}
          <span className="text-[#FFA500]">Marketplace</span>
        </h2>

        <p className="mt-0.5 text-[8px] font-bold leading-tight text-[#B00000] sm:text-[9px]">
          Agusan del Sur Indigenous Crafts and Experiences
        </p>
      </div>
    </div>

    <p className="mt-2 text-xs font-medium text-ochre-800">
      Preserving Cultural Heritage · Agusan del Sur, Philippines
    </p>
            <p className="text-[11px] text-stone-400">registry@culturalmarketplace.local</p>
          </div>

          <div className="text-right sm:text-right">
            <span className="inline-block rounded-lg bg-ochre-50 border border-ochre-300 px-3 py-1 text-xs font-bold text-ochre-900 uppercase tracking-wider print:border print:border-stone-300">
              Official Patron Receipt
            </span>
            <p className="mt-2 text-base font-mono font-bold text-charcoal-900">
              {receiptNumber}
            </p>
            <p className="text-xs text-stone-500">Date: {formattedDate}</p>
          </div>
        </div>

        {/* Customer & Billing / Delivery Info */}
        <div className="grid grid-cols-1 gap-6 py-5 text-sm border-b border-stone-200 print:grid-cols-2 print:gap-3 print:py-2 print:text-[10px] sm:grid-cols-2">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-400">
              Billed To:
            </h3>
            <p className="mt-1 font-semibold text-stone-800">{customer.name}</p>
            <p className="text-xs text-stone-500">{customer.email}</p>
            {order.shipping_address ? (
              <div className="mt-2 text-xs text-stone-600 whitespace-pre-line bg-stone-50 p-2.5 rounded-lg border border-stone-200">
                <p className="flex items-center gap-1 font-semibold text-stone-700">
                  <Package size={14} className="text-ochre-700" aria-hidden="true" />
                  Delivery Address:
                </p>
                {order.shipping_address}
              </div>
            ) : (
              <p className="text-xs text-stone-400 mt-1 italic">
                Digital Cultural Workshop Booking (No physical shipping required)
              </p>
            )}
          </div>

          <div className="sm:text-right">
            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-400">
              Payment & Fulfillment:
            </h3>
            <p className="mt-1 inline-flex items-center gap-1.5 font-semibold text-stone-800">
              {order.payment_method === 'gcash' ? (
                <CreditCard size={15} className="text-ochre-700" aria-hidden="true" />
              ) : (
                <Banknote size={15} className="text-ochre-700" aria-hidden="true" />
              )}
              {order.payment_method === 'gcash' ? 'GCash Digital Payment' : 'Cash on Delivery'}
            </p>
            <p className="text-xs text-stone-600 mt-0.5">
              Status: <span className="font-bold uppercase text-ochre-800">{order.status.replace(/_/g, ' ')}</span>
            </p>
            {order.payment_reference && (
              <p className="text-xs text-stone-500 mt-1 font-mono">
                Ref: {order.payment_reference}
              </p>
            )}
            {order.notes && (
              <p className="text-xs text-stone-500 mt-2 italic bg-stone-50 p-2 rounded border border-stone-100">
                Note to Artisan: &ldquo;{order.notes}&rdquo;
              </p>
            )}
          </div>
        </div>

        {/* Itemized Table */}
        <div className="py-5 print:py-2">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-stone-400 print:mb-1">
            Itemized Purchase Summary
          </h3>
          <div className="overflow-x-auto touch-scroll -mx-1 sm:mx-0 [scrollbar-width:thin]">
            <table className="w-full min-w-[500px] border-collapse text-left text-sm print:min-w-0 print:text-[9px] sm:min-w-0">
              <thead>
                <tr className="border-b border-stone-200 text-xs font-semibold text-stone-500 uppercase">
                  <th className="py-2.5 print:py-1">Item / Description</th>
                  <th className="py-2.5 text-center print:py-1">Type</th>
                  <th className="py-2.5 text-center print:py-1">Qty</th>
                  <th className="py-2.5 text-right print:py-1">Price</th>
                  <th className="py-2.5 text-right print:py-1">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {items.map((i) => {
                  const itemTotal = Number(i.price) * i.quantity;
                  const isWorkshop = i.purchase_type === 'workshop';
                  return (
                    <tr key={i.id} className="align-top">
                      <td className="py-3 print:py-1">
                        <p className="font-semibold text-stone-800">{i.product_name}</p>
                        {i.selected_variant && (
                          <p className="text-xs text-stone-500 mt-0.5">
                            <Palette size={13} className="mr-1 inline-block text-ochre-700" aria-hidden="true" />
                            Selected Variation: <span className="font-medium text-stone-700">{i.selected_variant}</span>
                          </p>
                        )}
                        {isWorkshop && (
                          <div className="mt-1 space-y-0.5 text-xs text-charcoal-900 bg-ochre-50/80 p-2.5 rounded-lg border border-ochre-200/80">
                            {i.ticket_code && (
                              <p className="flex items-center gap-1 font-sans font-bold text-crimson-700">
                                <Ticket size={14} aria-hidden="true" />
                                Admission Ticket: <span className="font-mono">{i.ticket_code}</span>
                              </p>
                            )}
                            {i.selected_session && (
                              <p>
                                <CalendarDays size={13} className="mr-1 inline-block text-ochre-700" aria-hidden="true" />
                                Session: {i.selected_session.date} ({i.selected_session.time_start}–{i.selected_session.time_end})
                                {i.selected_session.location && (
                                  <span className="ml-1 inline-flex items-center gap-1">
                                    <MapPin size={13} className="text-ochre-700" aria-hidden="true" />
                                    {i.selected_session.location}
                                  </span>
                                )}
                              </p>
                            )}
                            {i.attendee_name && (
                              <div className="pt-0.5 flex items-center gap-1.5 flex-wrap">
                                <span className="inline-flex items-center gap-1 text-stone-500">
                                  <UserRound size={13} aria-hidden="true" />
                                  Attendee(s):
                                </span>
                                {i.attendee_name.includes(',') ? (
                                  <span className="inline-flex flex-wrap gap-1 align-middle">
                                    {i.attendee_name.split(',').map((name, idx) => (
                                      <span key={idx} className="rounded bg-stone-100 border border-stone-200 px-1.5 py-0.2 font-semibold text-stone-800 text-[11px]">
                                        {name.trim()}
                                      </span>
                                    ))}
                                  </span>
                                ) : (
                                  <span className="font-semibold text-stone-800">{i.attendee_name}</span>
                                )}
                                {i.attendee_for === 'others' && (
                                  <span className="rounded bg-ochre-200 px-1.5 py-0.5 text-[10px] font-bold text-charcoal-950">
                                    Guest / Group
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3 text-center text-xs text-stone-600 print:py-1 print:text-[9px]">
                        {isWorkshop ? (
                          <span className="badge bg-ochre-100 text-ochre-900 border border-ochre-300 font-semibold">Workshop</span>
                        ) : (
                          <span className="badge bg-stone-100 text-stone-700">Craft</span>
                        )}
                      </td>
                      <td className="py-3 text-center text-stone-700 print:py-1">{i.quantity}</td>
                      <td className="py-3 text-right text-stone-700 font-sans print:py-1">
                        ₱{Number(i.price).toFixed(2)}
                      </td>
                      <td className="py-3 text-right font-bold text-stone-900 font-sans print:py-1">
                        ₱{itemTotal.toFixed(2)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Totals Section */}
        <div className="flex justify-end border-t-2 border-stone-200 pt-4 print:pt-2">
          <div className="w-72 space-y-2 text-sm print:space-y-1 print:text-xs">
            <div className="flex justify-between text-stone-600">
              <span>Subtotal:</span>
              <span className="font-sans">₱{Number(order.total_amount).toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-stone-600">
              <span>Shipping / Booking Fee:</span>
              <span className="text-charcoal-800 font-semibold">Included / Free</span>
            </div>
            <div className="border-t border-abaca-200 pt-2 flex justify-between text-base font-bold text-charcoal-900">
              <span>Grand Total:</span>
              <span className="font-sans text-xl text-crimson-700">₱{Number(order.total_amount).toFixed(2)}</span>
            </div>
          </div>
        </div>

      </div>

      {/* 3. Official Admission Ticket Pass (If Order contains Workshop / Experience) */}
      {hasWorkshop && (
        <div className="space-y-4 print:hidden">
          <div className="flex items-center justify-between border-b border-stone-200 pb-2">
            <div>
              <h2 className="flex items-center gap-2 font-sans text-xl font-bold text-charcoal-900">
                <Ticket size={20} className="text-ochre-700" aria-hidden="true" />
                <span>Official Workshop Admission Tickets</span>
              </h2>
              <p className="text-xs text-stone-500">
                Present your admission ticket code upon arrival at the artisan studio venue.
              </p>
            </div>
            <span className="badge bg-ochre-100 text-ochre-900 border border-ochre-300 text-xs font-semibold">
              {workshopItems.length} {workshopItems.length === 1 ? 'Pass' : 'Passes'}
            </span>
          </div>

          {workshopItems.map((item, idx) => {
            const artisan = artisanMap[item.artisan_id];
            const product = productMap[item.product_id];
            const venue = item.selected_session?.location || product?.tutorial_location || 'Cultural Workshop Studio, Agusan del Sur';

            return (
              <div
                key={item.id || idx}
                id={`ticket-${item.id}`}
                className="card overflow-hidden border-2 border-ochre-400 bg-white shadow-md print:shadow-none print:border-stone-400"
              >
                {/* Ticket Top Ribbon */}
                <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-charcoal-950 via-crimson-900 to-charcoal-900 px-6 py-3.5 text-white">
                  <div className="flex items-center gap-2">
                    <Ticket size={20} className="text-ochre-300" aria-hidden="true" />
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-ochre-300">
                        Cultural Heritage Masterclass Admission Pass
                      </p>
                      <p className="font-sans text-base font-bold text-white">
                        {item.product_name}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-white/20 px-3 py-1 font-mono text-sm font-bold text-white border border-white/30">
                       {item.ticket_code || `TKT-${order.id}-${item.id}`}
                    </span>
                  </div>
                </div>

                {/* Ticket Pass Core Body */}
                <div className="p-6 space-y-5">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    {/* Session Schedule */}
                    <div className="rounded-xl bg-stone-50 p-3.5 border border-stone-200">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-stone-500">
                        <CalendarDays size={13} className="mr-1 inline-block text-ochre-700" aria-hidden="true" />
                        Scheduled Date & Time
                      </p>
                      <p className="mt-1 font-sans text-base font-bold text-stone-800">
                        {item.selected_session?.date || 'Confirmed Reservation'}
                      </p>
                      {item.selected_session?.time_start && (
                        <p className="text-xs font-medium text-stone-600 mt-0.5">
                           {item.selected_session.time_start} – {item.selected_session.time_end}
                        </p>
                      )}
                    </div>

                    {/* Venue Studio */}
                    <div className="rounded-xl bg-stone-50 p-3.5 border border-stone-200">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-stone-500">
                        <MapPin size={13} className="mr-1 inline-block text-ochre-700" aria-hidden="true" />
                        Studio Venue Location
                      </p>
                      <p className="mt-1 font-semibold text-stone-800 text-sm line-clamp-2">
                        {venue}
                      </p>
                      <p className="text-[11px] text-stone-500 mt-0.5">Agusan del Sur, Philippines</p>
                    </div>

                    {/* Master Artisan Instructor */}
                    <div className="rounded-xl bg-stone-50 p-3.5 border border-stone-200">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-stone-500">
                        Master Artisan Instructor
                      </p>
                      <p className="mt-1 font-semibold text-stone-800 text-sm">
                        {artisan?.name ?? 'Master Artisan'}
                      </p>
                      {artisan?.business_name && (
                        <p className="text-xs text-brand-700">{artisan.business_name}</p>
                      )}
                      {artisan?.phone && (
                        <p className="text-[11px] text-stone-500 mt-0.5"> {artisan.phone}</p>
                      )}
                    </div>
                  </div>

                  {/* Registered Attendees & Passes */}
                  <div className="flex flex-wrap items-center justify-between gap-4 border-t border-b border-stone-200 py-3 text-sm">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <p className="text-xs text-stone-500 uppercase tracking-wider font-semibold">
                          Registered Attendee(s)
                        </p>
                        {item.attendee_for === 'others' && (
                          <span className="rounded bg-ochre-100 text-ochre-900 px-1.5 py-0.5 text-[10px] font-bold border border-ochre-300">
                            Booked for Others / Group
                          </span>
                        )}
                      </div>
                      {item.attendee_name && item.attendee_name.includes(',') ? (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {item.attendee_name.split(',').map((name, i) => (
                            <span key={i} className="inline-flex items-center gap-1 rounded-md bg-stone-100 px-2 py-0.5 text-xs font-bold text-stone-800 border border-stone-200">
                              <UserRound size={13} className="text-ochre-700" aria-hidden="true" />
                              {name.trim()}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="font-bold text-stone-900 text-base flex items-center gap-2">
                          <UserRound size={15} className="text-ochre-700" aria-hidden="true" />
                          <span>{item.attendee_name || customer.name}</span>
                          {item.selected_variant && (
                            <span className="text-xs font-normal text-stone-500">
                              (Variant: {item.selected_variant})
                            </span>
                          )}
                        </p>
                      )}
                      <p className="text-xs text-stone-500">
                        Booking Contact / Buyer: {customer.name} ({customer.email})
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-xs text-stone-500 uppercase tracking-wider font-semibold">
                        Total Passes
                      </p>
                      <p className="font-sans text-lg font-bold text-charcoal-900">
                        {item.quantity} seat{item.quantity > 1 ? 's' : ''}
                      </p>
                      <p className="inline-flex items-center gap-1 text-xs font-bold text-ochre-800">
                        <CheckCircle2 size={13} aria-hidden="true" />
                        Admission Confirmed
                      </p>
                    </div>
                  </div>

                  {/* Live Venue Map Pathfinding (Screen only) */}
                  <div className="print:hidden space-y-2 pt-1">
                    <div className="flex items-center justify-between">
                      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-stone-700">
                        <Navigation size={14} className="text-ochre-700" aria-hidden="true" />
                        Live Studio Pathfinding & GPS Navigation
                      </p>
                      <span className="text-[11px] text-stone-400">Agusan del Sur Interactive Map</span>
                    </div>

                    <ExperienceMap
                      lat={product?.tutorial_lat ?? 8.5085}
                      lng={product?.tutorial_lng ?? 125.9789}
                      locationName={venue}
                      artisanPhone={artisan?.phone ?? undefined}
                    />
                  </div>
                </div>

                {/* Ticket Footer Tear-Off Bar */}
                <div className="border-t border-dashed border-stone-300 bg-stone-50 px-6 py-2.5 flex flex-wrap items-center justify-between text-[11px] text-stone-500">
                  <span>Present digital pass or printed copy upon arrival.</span>
                  <span className="font-mono font-semibold text-stone-700">AUTH-CODE: {item.ticket_code}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
