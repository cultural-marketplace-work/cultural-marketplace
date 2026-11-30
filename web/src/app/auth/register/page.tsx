import Link from 'next/link';
import { LogIn, ShoppingBag } from 'lucide-react';
import WeaveDivider from '@/components/WeaveDivider';
import { getSettings } from '@/lib/db';
import CustomerRegisterForm from './CustomerRegisterForm';

export const dynamic = 'force-dynamic';

export default async function RegisterPage() {
  const settings = await getSettings();

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-3 py-8">
      {/* Registration Card */}
      <div className="registration-route-enter w-full max-w-[450px] overflow-hidden rounded-[18px] border border-stone-300 bg-white">
        {/* Logo and Brand Name (links back to the storefront) */}
        <Link
          href="/"
          aria-label="Cultural Marketplace — home"
          className="flex items-center justify-center gap-2 px-4 py-2.5"
        >
          <img  
            src="/images/cultural-marketplace-logo.png"
            alt="Cultural Marketplace Logo"
            className="h-7 w-auto max-w-[74px] object-contain"
          />

          <div className="flex min-w-0 flex-col leading-tight">
            <h1 className="text-[15px] font-extrabold tracking-tight">
              <span className="text-[#8B0000]">Cultural</span>{' '}
              <span className="text-[#FFA500]">Marketplace</span>
            </h1>

            <p className="mt-0.5 text-[6px] font-bold text-[#B00000]">
              Agusan del Sur Indigenous Crafts and Experiences
            </p>
          </div>
        </Link>

        <WeaveDivider pattern="kalinga" className="!h-2" />

        {/* Body */}
        <div className="px-5 pb-5 pt-4">
          {/* Page Heading */}
          <div className="text-center">
            <h2 className="font-serif text-[18px] font-bold leading-tight text-charcoal-900">
              Join the Community
            </h2>

            <p className="mx-auto mt-2 max-w-md text-[12px] leading-[1.4] text-stone-500">
              Create a buyer account to shop authentic crafts and join cultural experiences.
            </p>
          </div>

          {/* Registration Form */}
          <div className="w-full min-w-0">
            <CustomerRegisterForm
              termsAndConditions={settings.terms_conditions ?? ''}
              privacyPolicy={settings.privacy_policy ?? ''}
            />
          </div>

          {/* Sign In Link */}
          <p className="mt-2 text-center text-[12px] leading-snug text-stone-500">
            Already have an account?{' '}
            <Link
              className="inline-flex items-center gap-1 font-medium text-crimson-700 no-underline transition hover:text-crimson-800"
              href="/auth/login"
            >
              <LogIn size={13} aria-hidden="true" />
              Log in
            </Link>
          </p>
          <p className="mt-0.5 text-center text-[12px] leading-snug text-stone-500">
            <Link
              href="/"
              className="inline-flex items-center gap-1 font-medium text-stone-600 no-underline transition hover:text-charcoal-900"
            >
              <ShoppingBag size={13} aria-hidden="true" />
              Marketplace
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
