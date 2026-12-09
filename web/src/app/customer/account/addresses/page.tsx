import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ShoppingBag } from 'lucide-react';
import { getSession } from '@/lib/auth';
import { listAddresses } from '@/lib/db';
import AddressesClient from './AddressesClient';

export const dynamic = 'force-dynamic';

export default async function CustomerAddressesPage() {
  const session = await getSession();
  if (!session || session.role !== 'customer') redirect('/auth/login?next=/customer/account/addresses');

  const addresses = await listAddresses(session.id);
  return (
    <main className="min-h-screen bg-[#FCF9F4] px-4 py-7 font-sans sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <section className="relative overflow-hidden rounded-2xl border border-[#E8DCCB] bg-white p-6 shadow-sm sm:p-8">
          <div
            aria-hidden="true"
            className="absolute -right-10 -top-12 h-48 w-48 rounded-full bg-[#F8EEDC] opacity-70"
          />
          <div
            aria-hidden="true"
            className="absolute -right-2 bottom-0 h-24 w-24 rounded-full border-[14px] border-[#F3E5CD] opacity-50"
          />

          <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#80500D]">
                Customer Account · Delivery Locations
              </p>
              <h1 className="mt-2 font-serif text-3xl font-bold text-[#3D3028] sm:text-4xl">
                Delivery Addresses
              </h1>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#71675F]">
                Save and organize your delivery addresses so checkout is quick, accurate, and ready for your next handcrafted order.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/cart"
                className="inline-flex items-center gap-2 rounded-lg bg-[#8B0000] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#6F0000]"
              >
                <ShoppingBag size={14} aria-hidden="true" />
                <span>Go to Basket</span>
              </Link>
              <Link
                href="/customer/account/dashboard"
                className="inline-flex items-center gap-2 rounded-lg border border-[#D6B56D] bg-white px-5 py-2.5 text-xs font-bold text-[#8B0000] transition hover:bg-[#FFF5E4]"
              >
                <span>Back to Logbook</span>
              </Link>
            </div>
          </div>
        </section>

        <AddressesClient
          initial={addresses.map((a) => ({
            id: a.id, label: a.label, full_name: a.full_name, phone: a.phone,
            address: a.address, landmark: a.landmark, is_default: a.is_default,
          }))}
        />
      </div>
    </main>
  );
}
