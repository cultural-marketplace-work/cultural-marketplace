import { WalletCards } from 'lucide-react';
import { getAdminPaymentManagementData } from '@/lib/db';
import PaymentManagementClient from './PaymentManagementClient';

export const dynamic = 'force-dynamic';

export default async function AdminPaymentManagementPage() {
  const { payments, earnings } = await getAdminPaymentManagementData();

  return (
    <main className="mx-auto min-w-0 w-full max-w-6xl space-y-6 font-sans">
      <header className="relative isolate overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-[#4b1717] via-[#7f2422] to-[#9E2A2B] px-6 py-7 text-white shadow-lg sm:px-9 sm:py-9">
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 opacity-[0.12]"
          style={{ backgroundImage: "url('/images/kalinga-weave.svg')", backgroundSize: '240px' }}
        />
        <div className="relative max-w-3xl">
          <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-ochre-200">
            <WalletCards size={15} aria-hidden="true" />
            Financial oversight
          </p>
          <h1 className="mt-3 font-serif text-3xl font-bold leading-tight sm:text-4xl">
            Payment Management
          </h1>
          <p className="mt-3 text-sm leading-6 text-white/75 sm:text-base">
            Monitor simulated transactions, payment status and references, platform
            commission calculations, and artisan earnings records.
          </p>
        </div>
      </header>

      <PaymentManagementClient payments={payments} earnings={earnings} />
    </main>
  );
}
