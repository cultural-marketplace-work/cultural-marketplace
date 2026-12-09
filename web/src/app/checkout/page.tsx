import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ShoppingBasket } from 'lucide-react';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { getSession } from '@/lib/auth';
import { getCart, getUserPhone } from '@/lib/db';
import { listAddresses } from '@/lib/adminDb';
import CheckoutClient from './CheckoutClient';

export const dynamic = 'force-dynamic';

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams?: Promise<{ items?: string }>;
}) {
  const session = await getSession();
  if (!session) redirect('/auth/login?next=/checkout');
  if (session.role !== 'customer') redirect('/');

  const sp = searchParams ? await searchParams : {};
  const selectedParam = sp.items;
  const selectedItemIds = selectedParam
    ? new Set(
        selectedParam
          .split(',')
          .map((x) => Number(x.trim()))
          .filter((n) => !isNaN(n) && n > 0)
      )
    : null;

  const [cart, addresses, profilePhone] = await Promise.all([
    getCart(session.id),
    listAddresses(session.id),
    getUserPhone(session.id),
  ]);

  const items = cart
    .filter((i) => i.product && (!selectedItemIds || selectedItemIds.has(i.id)))
    .map((i) => {
      const p = i.product!;
      let itemPrice = Number(p.price);

      if (i.purchase_type === 'workshop') {
        itemPrice = p.tutorial_fee_type === 'free' ? 0 : Number(p.tutorial_price ?? p.price);
      } else if (i.selected_variant && p.variations_data) {
        const matching = p.variations_data.filter(
          (x) =>
            `${x.typeLabel}: ${x.name}` === i.selected_variant ||
            (i.selected_variant && i.selected_variant.includes(`${x.typeLabel}: ${x.name}`))
        );
        matching.forEach((v) => {
          if (v && v.price > 0) itemPrice += Number(v.price);
        });
      }

      return {
        cart_item_id: i.id,
        name: p.name,
        price: itemPrice,
        quantity: i.quantity,
        variant: i.selected_variant,
        attendee_name: i.attendee_name ?? null,
        attendee_for: i.attendee_for ?? null,
        purchase_type: i.purchase_type,
        product_id: i.product_id,
        artisan_id: p.artisan_id,
        image_path: p.image_path ?? null,
        selected_session: i.selected_session ?? null,
      };
    });

  const addressRows = addresses.map((a) => ({
    id: a.id,
    label: a.label,
    full_name: a.full_name,
    phone: a.phone,
    address: a.address,
    landmark: a.landmark,
    is_default: a.is_default,
  }));

  return (
    <div
      className="min-h-screen flex flex-col bg-canvas text-charcoal-900"
      style={{ fontFamily: 'Arial, var(--font-sans), sans-serif' }}
    >
      <Header />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-7 sm:py-9">
        {/* Breadcrumb Navigation */}
        <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-2 text-xs text-abaca-700">
          <Link href="/" className="transition hover:text-crimson-700">
            Home
          </Link>
          <span>/</span>
          <Link href="/cart" className="transition hover:text-crimson-700">
            Artisan Basket
          </Link>
          <span>/</span>
          <span className="font-bold text-charcoal-900">Checkout</span>
        </nav>

        {/* Checkout Header Card */}
        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-charcoal-900 sm:text-3xl">
                Secure Artisan Checkout
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-charcoal-500 sm:text-sm">
                Confirm your delivery details and complete your order using Payment First via GCash.
              </p>
            </div>

            <Link
              href="/cart"
              className="inline-flex shrink-0 items-center justify-center gap-1.5 self-start rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-xs font-bold text-charcoal-900 transition hover:bg-stone-50 sm:self-center"
            >
              <span>Return to Basket</span>
            </Link>
          </div>
        </section>

        {items.length === 0 ? (
          <div className="mx-auto my-12 max-w-md rounded-2xl border border-abaca-200 bg-white p-9 text-center shadow-xs">
            <ShoppingBasket className="mx-auto mb-3 h-10 w-10 text-ochre-600" aria-hidden="true" />
            <h2 className="text-lg font-bold text-charcoal-900">
              No items selected for checkout
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-charcoal-500">
              Please select at least one handcrafted item or workshop pass in your artisan basket.
            </p>
            <Link
              className="btn-primary mt-6 inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold"
              href="/cart"
            >
              <span>Return to Artisan Basket</span>
            </Link>
          </div>
        ) : (
          <div className="mt-6">
            <CheckoutClient
              items={items}
              profile={{ name: session.name, phone: profilePhone ?? '' }}
              addresses={addressRows}
            />
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
