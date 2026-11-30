import Link from 'next/link';

type RegistrationRoleTabsProps = {
  activeRole: 'buyer' | 'artisan';
};

export default function RegistrationRoleTabs({ activeRole }: RegistrationRoleTabsProps) {
  return (
    <nav
      aria-label="Choose an account type"
      className="mx-auto mt-4 grid w-full grid-cols-2 gap-2 rounded-lg border border-stone-200 bg-stone-100 p-1"
    >
      <Link
        href="/auth/register"
        aria-current={activeRole === 'buyer' ? 'page' : undefined}
        className={`flex min-h-10 items-center justify-center rounded-md border px-3 text-xs font-bold uppercase tracking-wide transition-all duration-300 ease-in-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-crimson-600 focus-visible:ring-offset-1 ${
          activeRole === 'buyer'
            ? 'border-crimson-700 bg-[#a00000] text-white shadow-sm'
            : 'border-transparent bg-white text-stone-600 hover:border-ochre-300 hover:bg-ochre-50 hover:text-crimson-800'
        }`}
      >
        Buyer
      </Link>
      <Link
        href="/auth/register-artisan"
        aria-current={activeRole === 'artisan' ? 'page' : undefined}
        className={`flex min-h-10 items-center justify-center rounded-md border px-3 text-xs font-bold uppercase tracking-wide transition-all duration-300 ease-in-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-crimson-600 focus-visible:ring-offset-1 ${
          activeRole === 'artisan'
            ? 'border-crimson-700 bg-[#a00000] text-white shadow-sm'
            : 'border-transparent bg-white text-stone-600 hover:border-ochre-300 hover:bg-ochre-50 hover:text-crimson-800'
        }`}
      >
        Artisan
      </Link>
    </nav>
  );
}
