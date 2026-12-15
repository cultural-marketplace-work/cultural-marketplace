import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { requireVerifiedArtisan } from '@/lib/artisanAuth';
import { listCategories } from '@/lib/db';
import ProductForm from '../ProductForm';
import NewProductHeader from './NewProductHeader';

export const dynamic = 'force-dynamic';

export default async function NewProductPage() {
  const session = await getSession();
  if (!session || session.role !== 'artisan') redirect('/auth/login?next=/artisan/products/new');
  await requireVerifiedArtisan(session.id);

  const categories = await listCategories('product');
  return (
    <main className="mx-auto max-w-4xl px-2 py-4 sm:px-4 sm:py-6">
      <NewProductHeader />
      <ProductForm mode="create" categories={categories} />
    </main>
  );
}
