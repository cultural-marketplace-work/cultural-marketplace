import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ShoppingBasket } from 'lucide-react';
import { getSession } from '@/lib/auth';
import { getCart } from '@/lib/db';
import CartClient from '@/app/cart/CartClient';

export const dynamic = 'force-dynamic';

export default async function CustomerAccountCartPage() {
  const session = await getSession();
  if (!session || session.role !== 'customer') {
    redirect('/auth/login?next=/customer/account/cart');
  }

  const cart = await getCart(session.id);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <section className="overflow-hidden rounded-2xl border border-abaca-200 bg-white shadow-sm">
        <div className="h-1 bg-gradient-to-r from-crimson-800 via-[#C5832B] to-[#E8DCCB]" />
        <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7">
          <div className="flex min-w-0 items-start gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-ochre-200 bg-ochre-50 text-crimson-700">
              <ShoppingBasket size={24} strokeWidth={1.8} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-stone-500">
                <Link href="/customer/account/dashboard" className="transition-colors hover:text-crimson-700">
                  Dashboard
                </Link>
                <span aria-hidden="true">/</span>
                <span aria-current="page" className="font-semibold text-charcoal-800">
                  My Basket
                </span>
              </nav>
              <h1 className="mt-2 font-sans text-2xl font-bold text-charcoal-900 sm:text-3xl">
                My Basket
              </h1>
              <p className="mt-1 max-w-xl text-sm leading-relaxed text-stone-600">
                Review your handcrafted selections and workshop passes before completing the secure exchange.
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 self-start rounded-full border border-ochre-200 bg-ochre-50 px-3 py-1.5 sm:self-center">
            <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-crimson-700 px-1 text-[11px] font-bold text-white">
              {cart.length}
            </span>
            <span className="text-xs font-semibold text-charcoal-800">
              {cart.length === 1 ? 'item' : 'items'} in basket
            </span>
          </div>
        </div>
      </section>

      <CartClient
        initialItems={cart.map((i) => {
          let itemPrice = Number(i.product?.price ?? 0);
          if (i.purchase_type === 'workshop') {
            itemPrice = Number(i.product?.tutorial_price ?? i.product?.price ?? 0);
          } else if (i.selected_variant && i.product?.variations_data) {
            const matching = i.product.variations_data.filter((x) =>
              `${x.typeLabel}: ${x.name}` === i.selected_variant ||
              (i.selected_variant && i.selected_variant.includes(`${x.typeLabel}: ${x.name}`))
            );
            matching.forEach((v) => {
              if (v && v.price > 0) itemPrice += Number(v.price);
            });
          }
          return {
            id: i.id,
            product_id: i.product_id,
            quantity: i.quantity,
            name: i.product?.name ?? 'Unknown product',
            price: itemPrice,
            variant: i.selected_variant,
            purchase_type: i.purchase_type,
            session: i.selected_session,
            image_path: i.product?.image_path ?? null,
            attendee_name: i.attendee_name ?? null,
            attendee_for: i.attendee_for ?? null,
          };
        })}
      />
    </div>
  );
}
