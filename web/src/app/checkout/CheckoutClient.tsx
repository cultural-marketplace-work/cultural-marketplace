'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  Lock,
  MapPin,
  MessageSquareText,
  Package,
  PlusCircle,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserRound,
  UsersRound,
  Wallet,
} from 'lucide-react';

// ---------------------------------------------------------------------------
// Types & Constants
// ---------------------------------------------------------------------------

export interface CheckoutSessionInfo {
  date: string;
  time_start: string;
  time_end: string;
  location?: string;
}

export interface CheckoutItem {
  cart_item_id: number;
  name: string;
  price: number;
  quantity: number;
  variant: string | null;
  purchase_type: string;
  product_id: number;
  artisan_id: number;
  attendee_name?: string | null;
  attendee_for?: string | null;
  image_path?: string | null;
  selected_session?: CheckoutSessionInfo | null;
}

export interface SavedAddress {
  id: number;
  label: string;
  full_name: string | null;
  phone: string | null;
  address: string;
  landmark: string | null;
  is_default: boolean;
}

const PHONE_RE = /^(09\d{9}|\+639\d{9})$/;

const ADDRESS_LABEL_PRESETS = ['Home', 'Work', 'Family', 'Shop'];

const QUICK_NOTE_PRESETS = [
  'Pack securely (fragile)',
  'Call upon arrival',
  'Leave at gate / reception',
  'Include care card if available',
];

const ARIAL_FONT_STYLE = { fontFamily: 'Arial, var(--font-sans), sans-serif' };

function scrollToSection(sectionId: string) {
  const el = document.getElementById(sectionId);
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export default function CheckoutClient({
  items,
  profile,
  addresses,
}: {
  items: CheckoutItem[];
  profile: { name: string; phone: string };
  addresses: SavedAddress[];
}) {
  const router = useRouter();
  const defaultAddress = addresses.find((a) => a.is_default) ?? addresses[0] ?? null;

  // 1. Contact & Delivery State
  const [fullName, setFullName] = useState(defaultAddress?.full_name || profile.name);
  const [phone, setPhone] = useState(defaultAddress?.phone || profile.phone);
  const [selectedId, setSelectedId] = useState<number | 'new'>(
    defaultAddress ? defaultAddress.id : 'new'
  );
  const [manualAddress, setManualAddress] = useState('');
  const [landmark, setLandmark] = useState('');
  const [saveAddress, setSaveAddress] = useState(true);
  const [addressLabel, setAddressLabel] = useState('Home');

  // 2. Order Notes & Interactive UI State
  const [notes, setNotes] = useState('');
  const [showPaymentGuide, setShowPaymentGuide] = useState(true);
  const [showItemsBreakdown, setShowItemsBreakdown] = useState(true);

  // 3. Submission State (Payment First only: GCash for paid orders)
  const paymentMethod = 'gcash' as const;
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Derived Values
  const selectedAddress = addresses.find((a) => a.id === selectedId) ?? null;
  const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const totalQty = items.reduce((sum, item) => sum + item.quantity, 0);
  const hasPhysicalCraft = items.some((i) => i.purchase_type === 'product');
  const hasWorkshopBooking = items.some((i) => i.purchase_type === 'workshop');

  const effectiveAddress = selectedAddress ? selectedAddress.address : manualAddress;
  const effectiveRecipientName = selectedAddress?.full_name || fullName;
  const effectivePhone = selectedAddress?.phone || phone;

  const isNameValid = effectiveRecipientName.trim().length > 0;
  const isPhoneValid = PHONE_RE.test(effectivePhone.trim());
  const isAddressValid = !hasPhysicalCraft || effectiveAddress.trim().length > 0;
  const isContactSectionReady = isNameValid && isPhoneValid && isAddressValid;

  // Toggle quick-note preset inside the notes string
  function toggleQuickNote(preset: string) {
    setError('');
    setNotes((prev) => {
      const parts = prev
        .split(' · ')
        .map((p) => p.trim())
        .filter(Boolean);
      const exists = parts.includes(preset);
      const next = exists ? parts.filter((p) => p !== preset) : [...parts, preset];
      return next.join(' · ');
    });
  }

  function selectSavedAddress(address: SavedAddress) {
    setError('');
    setSelectedId(address.id);
    if (address.full_name) setFullName(address.full_name);
    if (address.phone) setPhone(address.phone);
  }

  async function placeOrder() {
    setError('');

    // Validate required customer details before creating the order
    if (!isNameValid) {
      setError(
        hasPhysicalCraft
          ? 'Please enter the recipient full name for delivery.'
          : 'Please enter your full name for workshop registration.'
      );
      scrollToSection('checkout-contact-section');
      return;
    }

    if (!isPhoneValid) {
      setError(
        hasPhysicalCraft
          ? 'Please enter a valid Philippine mobile number (09xxxxxxxxx) — the courier needs it for delivery.'
          : 'Please enter a valid Philippine mobile number (09xxxxxxxxx) for booking updates.'
      );
      scrollToSection('checkout-contact-section');
      return;
    }

    if (!isAddressValid) {
      setError('Please select or enter the shipping address where your craft will be delivered.');
      scrollToSection('checkout-contact-section');
      return;
    }

    setBusy(true);

    const composedAddress = hasPhysicalCraft
      ? [
          effectiveRecipientName.trim(),
          effectivePhone.trim(),
          effectiveAddress.trim(),
          !selectedAddress && landmark.trim()
            ? `Landmark: ${landmark.trim()}`
            : selectedAddress?.landmark
            ? `Landmark: ${selectedAddress.landmark}`
            : '',
        ]
          .filter(Boolean)
          .join('\n')
      : 'Digital Workshop Booking (No Physical Shipping)';

    // Save newly entered address if requested
    if (selectedId === 'new' && saveAddress && manualAddress.trim()) {
      await fetch('/api/customer/account/addresses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create',
          label: addressLabel.trim() || 'Home',
          full_name: fullName.trim(),
          phone: phone.trim(),
          address: manualAddress.trim(),
          landmark: landmark.trim() || null,
          is_default: addresses.length === 0,
        }),
      }).catch(() => null);
    }

    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          address: composedAddress,
          notes,
          payment_method: paymentMethod,
          phone: effectivePhone.trim(),
          cart_item_ids: items.map((i) => i.cart_item_id),
        }),
      });
      const data = await res.json();
      setBusy(false);

      if (data.status === 'success') {
        router.push(data.redirect);
      } else {
        setError(data.message || 'Could not place the order.');
      }
    } catch {
      setBusy(false);
      setError('Network error while submitting your order. Please try again.');
    }
  }

  if (items.length === 0) {
    return (
      <p className="mt-8 text-sm text-charcoal-500" style={ARIAL_FONT_STYLE}>
        Your basket is empty — add a craft or workshop from the marketplace first.
      </p>
    );
  }

  return (
    <div className="space-y-6" style={ARIAL_FONT_STYLE}>
      {/* Interactive Step Progress Bar */}
      <div className="rounded-2xl border border-abaca-200 bg-white p-3.5 shadow-xs sm:p-4">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
          <Link
            href="/cart"
            className="flex items-center gap-2.5 rounded-xl border border-abaca-200 bg-canvas px-3 py-2 text-xs transition hover:border-ochre-400 hover:bg-ochre-50"
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ochre-600 text-[11px] font-bold text-white">
              <Check size={13} aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block font-bold text-charcoal-900">1. Basket</span>
              <span className="block truncate text-[11px] text-abaca-700">{totalQty} selected</span>
            </span>
          </Link>

          <button
            type="button"
            onClick={() => scrollToSection('checkout-contact-section')}
            className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-xs transition ${
              isContactSectionReady
                ? 'border-ochre-300 bg-ochre-50/70 hover:bg-ochre-50'
                : 'border-crimson-300 bg-crimson-50/60 hover:bg-crimson-50'
            }`}
          >
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white ${
                isContactSectionReady ? 'bg-ochre-600' : 'bg-crimson-600'
              }`}
            >
              {isContactSectionReady ? <Check size={13} aria-hidden="true" /> : '2'}
            </span>
            <span className="min-w-0">
              <span className="block font-bold text-charcoal-900">
                2. {hasPhysicalCraft ? 'Delivery' : 'Contact'}
              </span>
              <span
                className={`block truncate text-[11px] font-medium ${
                  isContactSectionReady ? 'text-ochre-800' : 'text-crimson-700'
                }`}
              >
                {isContactSectionReady ? 'Details ready' : 'Action needed'}
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => scrollToSection('checkout-payment-section')}
            className="flex items-center gap-2.5 rounded-xl border border-crimson-200 bg-crimson-50/40 px-3 py-2 text-left text-xs transition hover:bg-crimson-50"
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-crimson-600 text-[11px] font-bold text-white">
              3
            </span>
            <span className="min-w-0">
              <span className="block font-bold text-charcoal-900">3. Payment First</span>
              <span className="block truncate text-[11px] font-medium text-crimson-700">
                {total === 0 ? 'Free (₱0.00)' : 'GCash required'}
              </span>
            </span>
          </button>

          <div className="flex items-center gap-2.5 rounded-xl border border-abaca-200 bg-abaca-50/60 px-3 py-2 text-xs text-abaca-700">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-abaca-300 bg-white text-[11px] font-bold text-charcoal-700">
              4
            </span>
            <span className="min-w-0">
              <span className="block font-bold text-charcoal-800">4. Receipt</span>
              <span className="block truncate text-[11px]">After payment</span>
            </span>
          </div>
        </div>
      </div>

      {/* Main Two-Column Checkout Grid */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* LEFT COLUMN: Contact / Address, Notes, Payment First */}
        <div className="space-y-5 lg:col-span-7">
          {/* SECTION 1: Delivery Address or Workshop Contact */}
          <section
            id="checkout-contact-section"
            className="rounded-2xl border border-abaca-200 bg-white p-5 shadow-xs sm:p-6"
          >
            {hasPhysicalCraft ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-abaca-100 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-crimson-50 text-crimson-700">
                        <MapPin className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <h2 className="text-base font-bold text-charcoal-900 sm:text-lg">
                        Delivery Address &amp; Recipient
                      </h2>
                    </div>
                    <p className="mt-1 text-xs text-charcoal-500">
                      Choose a saved destination or add a new delivery address for your handcrafted items.
                    </p>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                      isContactSectionReady
                        ? 'border border-ochre-300 bg-ochre-50 text-ochre-800'
                        : 'border border-crimson-200 bg-crimson-50 text-crimson-700'
                    }`}
                  >
                    {isContactSectionReady ? (
                      <>
                        <CheckCircle2 size={12} aria-hidden="true" /> Ready
                      </>
                    ) : (
                      <>
                        <AlertCircle size={12} aria-hidden="true" /> Complete fields
                      </>
                    )}
                  </span>
                </div>

                {/* Saved Addresses List */}
                {addresses.length > 0 && (
                  <div className="space-y-2.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-abaca-700">
                      Saved Addresses ({addresses.length})
                    </p>

                    {addresses.map((addr) => {
                      const isChecked = selectedId === addr.id;
                      return (
                        <label
                          key={addr.id}
                          className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${
                            isChecked
                              ? 'border-crimson-600 bg-ochre-50/70 ring-2 ring-crimson-500/15 shadow-xs'
                              : 'border-abaca-200 bg-white hover:border-ochre-400 hover:bg-canvas'
                          }`}
                        >
                          <input
                            type="radio"
                            name="delivery_address"
                            className="mt-1 h-4 w-4 accent-crimson-600"
                            checked={isChecked}
                            onChange={() => selectSavedAddress(addr)}
                          />
                          <div className="min-w-0 flex-1 text-sm">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-charcoal-900">{addr.label}</span>
                              {addr.is_default && (
                                <span className="rounded-full border border-ochre-300 bg-ochre-100 px-2 py-0.5 text-[10px] font-bold text-ochre-900">
                                  Default
                                </span>
                              )}
                              {isChecked && (
                                <span className="rounded-full bg-crimson-600 px-2 py-0.5 text-[10px] font-bold text-white">
                                  Selected
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-xs font-bold text-charcoal-800">
                              {addr.full_name || fullName} · {addr.phone || phone}
                            </p>
                            <p className="mt-0.5 text-xs leading-relaxed text-charcoal-500">
                              {addr.address}
                            </p>
                            {addr.landmark && (
                              <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-abaca-700">
                                <MapPin className="h-3 w-3 text-ochre-700" aria-hidden="true" />
                                <span>Landmark: {addr.landmark}</span>
                              </p>
                            )}
                          </div>
                        </label>
                      );
                    })}

                    <label
                      className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 transition ${
                        selectedId === 'new'
                          ? 'border-crimson-600 bg-ochre-50/70 ring-2 ring-crimson-500/15'
                          : 'border-dashed border-abaca-300 bg-canvas hover:border-ochre-500 hover:bg-ochre-50/50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="delivery_address"
                        className="h-4 w-4 accent-crimson-600"
                        checked={selectedId === 'new'}
                        onChange={() => {
                          setError('');
                          setSelectedId('new');
                        }}
                      />
                      <PlusCircle className="h-4 w-4 text-crimson-700" aria-hidden="true" />
                      <span className="text-xs font-bold text-charcoal-900 sm:text-sm">
                        Deliver to a new or different address
                      </span>
                    </label>
                  </div>
                )}

                {/* New / Manual Address Form */}
                {selectedId === 'new' && (
                  <div className="space-y-3.5 rounded-xl border border-abaca-200 bg-canvas p-4 text-sm">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-ochre-800">
                      Destination Details
                    </p>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-bold text-charcoal-800">
                          Recipient Full Name *
                        </label>
                        <input
                          className="input mt-1"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="e.g. Juan Dela Cruz"
                          required
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between">
                          <label className="block text-xs font-bold text-charcoal-800">
                            Mobile Number *
                          </label>
                          {phone.trim().length > 0 && (
                            <span
                              className={`text-[10px] font-bold ${
                                PHONE_RE.test(phone.trim()) ? 'text-ochre-700' : 'text-crimson-600'
                              }`}
                            >
                              {PHONE_RE.test(phone.trim()) ? '✓ Valid PH mobile' : 'Use 09xxxxxxxxx'}
                            </span>
                          )}
                        </div>
                        <input
                          className="input mt-1"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="09xxxxxxxxx"
                          inputMode="tel"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-charcoal-800">
                        Complete Street Address / Purok / Barangay / Municipality *
                      </label>
                      <textarea
                        className="input mt-1 h-20 resize-y"
                        value={manualAddress}
                        onChange={(e) => setManualAddress(e.target.value)}
                        placeholder="e.g. Purok 8, Simulao, Bunawan Brook, Bunawan, Agusan del Sur"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-charcoal-800">
                        Landmark / Delivery Guide (optional)
                      </label>
                      <input
                        className="input mt-1"
                        value={landmark}
                        onChange={(e) => setLandmark(e.target.value)}
                        placeholder="e.g. Near the Barangay Hall, Yellow Gate"
                      />
                    </div>

                    <div className="space-y-2.5 border-t border-abaca-200 pt-3">
                      <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-charcoal-800">
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded accent-crimson-600"
                          checked={saveAddress}
                          onChange={(e) => setSaveAddress(e.target.checked)}
                        />
                        <span>Save this address to my address book for future orders</span>
                      </label>

                      {saveAddress && (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-bold text-abaca-700">Label:</span>
                          {ADDRESS_LABEL_PRESETS.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setAddressLabel(preset)}
                              className={`rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                                addressLabel === preset
                                  ? 'border-crimson-600 bg-crimson-600 text-white'
                                  : 'border-abaca-300 bg-white text-charcoal-700 hover:border-ochre-500 hover:bg-ochre-50'
                              }`}
                            >
                              {preset}
                            </button>
                          ))}
                          <input
                            className="input !w-28 !py-1 !text-xs"
                            value={addressLabel}
                            onChange={(e) => setAddressLabel(e.target.value)}
                            placeholder="Custom"
                            aria-label="Custom address label"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* Workshop-Only Contact Form */
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-abaca-100 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-ochre-100 text-ochre-800">
                        <UsersRound className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <h2 className="text-base font-bold text-charcoal-900 sm:text-lg">
                        Workshop Booking Contact
                      </h2>
                    </div>
                    <p className="mt-1 text-xs text-charcoal-500">
                      Your official admission pass and receipt will be issued to this contact.
                    </p>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                      isContactSectionReady
                        ? 'border border-ochre-300 bg-ochre-50 text-ochre-800'
                        : 'border border-crimson-200 bg-crimson-50 text-crimson-700'
                    }`}
                  >
                    {isContactSectionReady ? (
                      <>
                        <CheckCircle2 size={12} aria-hidden="true" /> Ready
                      </>
                    ) : (
                      <>
                        <AlertCircle size={12} aria-hidden="true" /> Complete fields
                      </>
                    )}
                  </span>
                </div>

                {items.some((i) => i.attendee_name) && (
                  <div className="space-y-1.5 rounded-xl border border-ochre-200 bg-ochre-50/80 p-3.5 text-xs text-charcoal-900">
                    <p className="flex items-center gap-1.5 font-bold text-ochre-900">
                      <UsersRound className="h-4 w-4 text-ochre-700" aria-hidden="true" />
                      <span>Registered Workshop Attendees</span>
                    </p>
                    <div className="space-y-1 pl-5">
                      {items
                        .filter((i) => i.attendee_name)
                        .map((i) => (
                          <div key={i.cart_item_id} className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium text-charcoal-700">{i.name}:</span>
                            <span className="font-bold text-charcoal-950">{i.attendee_name}</span>
                            {i.attendee_for === 'others' && (
                              <span className="rounded-full border border-ochre-300 bg-ochre-100 px-2 py-0.5 text-[10px] font-bold text-ochre-900">
                                Guest / Group
                              </span>
                            )}
                          </div>
                        ))}
                    </div>
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-charcoal-800">
                      Buyer / Contact Name *
                    </label>
                    <input
                      className="input"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Juan Dela Cruz"
                    />
                  </div>
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="block text-xs font-bold text-charcoal-800">
                        Mobile Number *
                      </label>
                      {phone.trim().length > 0 && (
                        <span
                          className={`text-[10px] font-bold ${
                            PHONE_RE.test(phone.trim()) ? 'text-ochre-700' : 'text-crimson-600'
                          }`}
                        >
                          {PHONE_RE.test(phone.trim()) ? '✓ Valid PH mobile' : 'Use 09xxxxxxxxx'}
                        </span>
                      )}
                    </div>
                    <input
                      className="input"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="09xxxxxxxxx"
                      inputMode="tel"
                    />
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* SECTION 2: Interactive Notes to Artisan */}
          <section className="rounded-2xl border border-abaca-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-ochre-50 text-ochre-700">
                  <MessageSquareText className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-charcoal-900">
                    Notes for the Artisan (Optional)
                  </h2>
                  <p className="text-xs text-charcoal-500">
                    Tap a quick instruction below or write your own request.
                  </p>
                </div>
              </div>
              {notes.trim().length > 0 && (
                <button
                  type="button"
                  onClick={() => setNotes('')}
                  className="text-xs font-bold text-crimson-700 hover:underline"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {QUICK_NOTE_PRESETS.map((preset) => {
                const active = notes.includes(preset);
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => toggleQuickNote(preset)}
                    className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold transition ${
                      active
                        ? 'border-crimson-600 bg-crimson-50 text-crimson-700'
                        : 'border-abaca-200 bg-canvas text-charcoal-700 hover:border-ochre-400 hover:bg-ochre-50'
                    }`}
                  >
                    {active && <Check size={12} aria-hidden="true" />}
                    <span>{preset}</span>
                  </button>
                );
              })}
            </div>

            <input
              className="input mt-3 text-sm"
              placeholder="e.g. Please pack securely, call upon arrival"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </section>

          {/* SECTION 3: Payment Method (ONLY Payment First) */}
          <section
            id="checkout-payment-section"
            className="rounded-2xl border border-abaca-200 bg-white p-5 shadow-xs sm:p-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-abaca-100 pb-3">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-crimson-50 text-crimson-700">
                  <Wallet className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-charcoal-900 sm:text-lg">
                    Payment Method
                  </h2>
                  <p className="text-xs text-charcoal-500">
                    {total === 0
                      ? 'Complimentary cultural workshop pass.'
                      : 'This marketplace uses Payment First to secure artisan orders.'}
                  </p>
                </div>
              </div>

              {total > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full border border-crimson-200 bg-crimson-50 px-2.5 py-1 text-[11px] font-bold text-crimson-700">
                  <Lock size={11} aria-hidden="true" />
                  <span>Payment First Only</span>
                </span>
              )}
            </div>

            {total === 0 ? (
              <div className="mt-4 rounded-xl border border-ochre-300 bg-ochre-50/70 p-4">
                <p className="flex items-center gap-2 text-sm font-bold text-charcoal-900">
                  <Sparkles size={16} className="text-ochre-700" aria-hidden="true" />
                  <span>Free Workshop Registration (₱0.00)</span>
                </p>
                <p className="mt-1 text-xs leading-relaxed text-charcoal-700">
                  This cultural crafting session is provided free of charge. No payment or e-wallet authorization is required.
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {/* Active & Only Payment Option: Payment First (GCash) */}
                <div className="rounded-xl border-2 border-crimson-600 bg-ochre-50/60 p-4 shadow-2xs">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-ochre-500/40 bg-charcoal-900 text-base font-bold text-ochre-400">
                        G
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-bold text-charcoal-900">
                            Payment First · GCash E-Wallet
                          </p>
                          <span className="rounded-full bg-crimson-600 px-2 py-0.5 text-[10px] font-bold text-white">
                            Active
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-charcoal-600">
                          Pay upfront before order preparation &amp; dispatch. Cash on Delivery is unavailable.
                        </p>
                      </div>
                    </div>

                    <CheckCircle2 className="h-5 w-5 shrink-0 text-crimson-700" aria-hidden="true" />
                  </div>

                  {/* Interactive Accordion: How Payment First Works */}
                  <div className="mt-3 border-t border-ochre-200/80 pt-3">
                    <button
                      type="button"
                      onClick={() => setShowPaymentGuide((prev) => !prev)}
                      className="flex w-full items-center justify-between text-left text-xs font-bold text-ochre-900 transition hover:text-crimson-700"
                      aria-expanded={showPaymentGuide}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Info size={14} className="text-ochre-700" aria-hidden="true" />
                        <span>How Payment First works</span>
                      </span>
                      {showPaymentGuide ? (
                        <ChevronUp size={15} aria-hidden="true" />
                      ) : (
                        <ChevronDown size={15} aria-hidden="true" />
                      )}
                    </button>

                    {showPaymentGuide && (
                      <ol className="mt-2.5 grid gap-2 sm:grid-cols-3">
                        <li className="rounded-lg border border-abaca-200 bg-white p-2.5 text-[11px]">
                          <p className="font-bold text-charcoal-900">1. Reserve Order</p>
                          <p className="mt-0.5 leading-relaxed text-charcoal-500">
                            Your selected craft or seat is locked while awaiting payment.
                          </p>
                        </li>
                        <li className="rounded-lg border border-abaca-200 bg-white p-2.5 text-[11px]">
                          <p className="font-bold text-charcoal-900">2. Authorize GCash</p>
                          <p className="mt-0.5 leading-relaxed text-charcoal-500">
                            Enter your 11-digit GCash number and 6-digit OTP on the next screen.
                          </p>
                        </li>
                        <li className="rounded-lg border border-abaca-200 bg-white p-2.5 text-[11px]">
                          <p className="font-bold text-charcoal-900">3. Instant Receipt</p>
                          <p className="mt-0.5 leading-relaxed text-charcoal-500">
                            Artisan is notified immediately and your official receipt is issued.
                          </p>
                        </li>
                      </ol>
                    )}
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* RIGHT COLUMN: Interactive Sticky Order Summary */}
        <aside className="lg:col-span-5">
          <div className="overflow-hidden rounded-2xl border border-abaca-200 border-t-4 border-t-crimson-600 bg-white p-5 shadow-sm sm:p-6 lg:sticky lg:top-20">
            <div className="flex items-center justify-between border-b border-abaca-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-charcoal-900 sm:text-lg">
                  Order Summary
                </h2>
                <p className="text-xs text-abaca-700">
                  {items.length} item{items.length === 1 ? '' : 's'} ({totalQty} total qty)
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowItemsBreakdown((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-lg border border-abaca-200 bg-canvas px-2.5 py-1 text-[11px] font-bold text-charcoal-800 transition hover:border-ochre-400 hover:bg-ochre-50"
                aria-expanded={showItemsBreakdown}
              >
                <span>{showItemsBreakdown ? 'Hide items' : 'Show items'}</span>
                {showItemsBreakdown ? (
                  <ChevronUp size={13} aria-hidden="true" />
                ) : (
                  <ChevronDown size={13} aria-hidden="true" />
                )}
              </button>
            </div>

            {/* Collapsible Item Breakdown */}
            {showItemsBreakdown && (
              <div className="mt-4 divide-y divide-abaca-100">
                {items.map((item) => (
                  <div key={item.cart_item_id} className="flex items-start gap-3 py-3 first:pt-0">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-abaca-200 bg-ecru">
                      {item.image_path ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.image_path}
                          alt={item.name}
                          className="h-full w-full object-cover"
                        />
                      ) : item.purchase_type === 'workshop' ? (
                        <BookOpen size={18} className="text-ochre-700" aria-hidden="true" />
                      ) : (
                        <Package size={18} className="text-ochre-700" aria-hidden="true" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="text-sm font-bold leading-snug text-charcoal-900">
                        {item.name}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-charcoal-500">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            item.purchase_type === 'workshop'
                              ? 'border border-ochre-300 bg-ochre-50 text-ochre-900'
                              : 'border border-abaca-200 bg-canvas text-charcoal-700'
                          }`}
                        >
                          {item.purchase_type === 'workshop' ? 'Workshop Booking' : 'Handcrafted Craft'}
                        </span>
                        <span>× {item.quantity}</span>
                        <span>· ₱{item.price.toFixed(2)} each</span>
                      </div>

                      {item.variant && (
                        <p className="text-xs font-semibold text-crimson-700">{item.variant}</p>
                      )}

                      {item.selected_session && (
                        <p className="inline-flex items-center gap-1 text-[11px] text-abaca-700">
                          <CalendarDays size={12} aria-hidden="true" />
                          <span>
                            {item.selected_session.date} ({item.selected_session.time_start}–
                            {item.selected_session.time_end})
                          </span>
                        </p>
                      )}

                      {item.attendee_name && (
                        <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-charcoal-800">
                          <span className="inline-flex items-center gap-1">
                            <UserRound size={12} aria-hidden="true" />
                            <span>Attendee: {item.attendee_name}</span>
                          </span>
                          {item.attendee_for === 'others' && (
                            <span className="rounded-full border border-ochre-300 bg-ochre-100 px-1.5 py-0.5 text-[10px] font-bold text-ochre-900">
                              Guest / Group
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <span className="shrink-0 font-sans tabular-nums text-sm font-bold text-charcoal-900">
                      ₱{(item.price * item.quantity).toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Live Delivery / Contact Snapshot */}
            <div className="mt-4 rounded-xl border border-abaca-200 bg-canvas p-3.5 text-xs">
              <p className="flex items-center gap-1.5 font-bold text-charcoal-900">
                {hasPhysicalCraft ? (
                  <>
                    <MapPin size={13} className="text-crimson-700" aria-hidden="true" />
                    <span>Delivering to</span>
                  </>
                ) : (
                  <>
                    <Smartphone size={13} className="text-ochre-700" aria-hidden="true" />
                    <span>Ticket Contact</span>
                  </>
                )}
              </p>
              <p className="mt-1 font-bold text-charcoal-800">
                {effectiveRecipientName || 'Recipient Name'} · {effectivePhone || 'Mobile Number'}
              </p>
              {hasPhysicalCraft && (
                <p className="mt-0.5 line-clamp-2 leading-relaxed text-charcoal-500">
                  {effectiveAddress || 'Please select or enter a delivery address'}
                </p>
              )}
            </div>

            {/* Interactive Readiness Checklist */}
            <div className="mt-4 space-y-1.5 rounded-xl border border-abaca-100 bg-abaca-50/50 p-3 text-xs">
              <button
                type="button"
                onClick={() => scrollToSection('checkout-contact-section')}
                className="flex w-full items-center justify-between text-left transition hover:text-crimson-700"
              >
                <span className="font-medium text-charcoal-700">
                  {hasPhysicalCraft ? 'Delivery address & phone' : 'Attendee contact & phone'}
                </span>
                <span
                  className={`font-bold ${
                    isContactSectionReady ? 'text-ochre-700' : 'text-crimson-600'
                  }`}
                >
                  {isContactSectionReady ? '✓ Ready' : 'Required'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('checkout-payment-section')}
                className="flex w-full items-center justify-between text-left transition hover:text-crimson-700"
              >
                <span className="font-medium text-charcoal-700">Payment mode</span>
                <span className="font-bold text-ochre-700">
                  {total === 0 ? '✓ Free Pass' : '✓ Payment First (GCash)'}
                </span>
              </button>
            </div>

            {/* Totals Breakdown */}
            <div className="mt-4 space-y-2 border-t border-abaca-200 pt-3.5">
              <div className="flex justify-between text-xs text-charcoal-500">
                <span>Items Subtotal</span>
                <span className="font-sans tabular-nums font-semibold text-charcoal-800">
                  ₱{total.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between text-xs text-charcoal-500">
                <span>Shipping Fee</span>
                <span className="font-bold text-ochre-800">Free / Standard Included</span>
              </div>
              <div className="flex items-baseline justify-between border-t border-abaca-100 pt-2.5">
                <span className="text-sm font-bold text-charcoal-900">Total Amount</span>
                <span className="font-sans tabular-nums text-xl font-bold text-crimson-700">
                  ₱{total.toFixed(2)}
                </span>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-xl border border-crimson-200 bg-crimson-50 px-3.5 py-2.5 text-xs font-medium text-crimson-800"
              >
                <AlertCircle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {hasWorkshopBooking && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-crimson-200 bg-crimson-50/70 px-3 py-2.5 text-xs leading-5 text-crimson-900">
                <AlertCircle size={15} className="mt-0.5 shrink-0 text-crimson-700" aria-hidden="true" />
                <p>
                  <strong className="font-bold">Booking policy:</strong> Once paid, there is{' '}
                  <strong className="font-bold">no refund</strong> and{' '}
                  <strong className="font-bold">no cancellation</strong> of bookings.
                </p>
              </div>
            )}

            <button
              type="button"
              className="btn-primary mt-4 flex w-full items-center justify-center gap-2 py-3.5 text-sm font-bold shadow-md disabled:cursor-not-allowed disabled:opacity-60"
              disabled={busy}
              onClick={placeOrder}
            >
              {busy ? (
                <span>Preparing Payment Step…</span>
              ) : total === 0 ? (
                <span>Confirm Free Workshop Booking</span>
              ) : (
                <span>Proceed to Payment First (GCash)</span>
              )}
            </button>

            <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-[11px] text-abaca-700">
              <ShieldCheck size={13} className="text-ochre-700" aria-hidden="true" />
              <span>
                {total === 0
                  ? 'Your workshop pass and session details will be issued immediately.'
                  : 'Next step: authorize your upfront GCash payment to confirm your order.'}
              </span>
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
