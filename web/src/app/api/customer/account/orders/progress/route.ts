import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { listCustomerOrderItemProgress } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getSession();
  if (!session || session.role !== 'customer') {
    return NextResponse.json({ status: 'error', message: 'Unauthorized.' }, { status: 401 });
  }

  const items = await listCustomerOrderItemProgress(session.id);
  return NextResponse.json(
    { items },
    { headers: { 'Cache-Control': 'no-store, max-age=0' } },
  );
}
