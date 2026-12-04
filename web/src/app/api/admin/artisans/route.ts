import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { updateArtisan, logActivity, pushNotification } from '@/lib/db';
import { deleteArtisanApplication } from '@/lib/adminDb';

export async function POST(req: Request) {
  const session = await getSession();
  if (!session || session.role !== 'admin') return NextResponse.json({ status: 'error' }, { status: 401 });

  const { action, id: rawId, ...fields } = (await req.json()) as { action: string; id: number; [k: string]: unknown };
  const id = Number(rawId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    return NextResponse.json({ status: 'error', message: 'Invalid artisan.' }, { status: 400 });
  }

  if (action === 'update') {
    await updateArtisan(id, fields as { name?: string; email?: string; phone?: string; location?: string; craft_type?: string; business_name?: string; bio?: string });
    await logActivity({ userId: session.id, role: 'admin', userName: session.name, action: 'artisan_update', description: `Admin updated artisan #${id}` });
  } else if (action === 'delete_application') {
    const result = await deleteArtisanApplication(id);
    if (!result.deleted) return NextResponse.json({ status: 'error', message: 'Artisan not found.' }, { status: 404 });
    const sideEffects = { notification: false, audit: false };
    try {
      await pushNotification({
        userId: id,
        role: 'artisan',
        type: 'verification_update',
        message: 'An administrator reset your artisan verification and removed your previously submitted verification data and evidence. Please open “Verify as an artisan” from your account and submit a new verification application. Your artisan account remains active.',
      });
      sideEffects.notification = true;
    } catch (error) {
      console.error('[admin artisan verification delete] notification failed:', error instanceof Error ? error.message : error);
    }
    try {
      await logActivity({
        userId: session.id,
        role: 'admin',
        userName: session.name,
        action: 'artisan_verification_delete',
        description: `Admin deleted the verification application for artisan #${id}`,
      });
      sideEffects.audit = true;
    } catch (error) {
      console.error('[admin artisan verification delete] audit log failed:', error instanceof Error ? error.message : error);
    }
    return NextResponse.json({
      status: 'success',
      ...sideEffects,
      ...(result.warning ? { warning: result.warning } : {}),
    });
  } else {
    return NextResponse.json({ status: 'error', message: 'Unknown action.' }, { status: 400 });
  }
  return NextResponse.json({ status: 'success' });
}
