import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { updateArtisan, hashPassword, logActivity, pushNotification } from '@/lib/db';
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
    const rawPassword = typeof fields.password === 'string' ? fields.password : '';
    if (rawPassword.length > 0 && (rawPassword.length < 8 || rawPassword.length > 128)) {
      return NextResponse.json(
        { status: 'error', message: 'Password must be between 8 and 128 characters.' },
        { status: 400 }
      );
    }

    const name = typeof fields.name === 'string' ? fields.name.trim() : undefined;
    if (name !== undefined && (!name || name.length > 100)) {
      return NextResponse.json(
        { status: 'error', message: 'Name is required and must be 100 characters or fewer.' },
        { status: 400 }
      );
    }

    const phone = typeof fields.phone === 'string' ? fields.phone.trim() : undefined;
    const location = typeof fields.location === 'string' ? fields.location.trim() : undefined;
    const craft_type = typeof fields.craft_type === 'string' ? fields.craft_type.trim() : undefined;
    const business_name = typeof fields.business_name === 'string' ? fields.business_name.trim() : undefined;
    const bio = typeof fields.bio === 'string' ? fields.bio : undefined;
    const passwordHash = rawPassword.length > 0 ? await hashPassword(rawPassword) : undefined;

    const updated = await updateArtisan(id, {
      ...(name !== undefined ? { name } : {}),
      ...(phone !== undefined ? { phone } : {}),
      ...(location !== undefined ? { location } : {}),
      ...(craft_type !== undefined ? { craft_type } : {}),
      ...(business_name !== undefined ? { business_name } : {}),
      ...(bio !== undefined ? { bio } : {}),
      ...(passwordHash ? { password: passwordHash } : {}),
    });
    if (!updated) return NextResponse.json({ status: 'error', message: 'Artisan not found.' }, { status: 404 });

    await logActivity({
      userId: session.id,
      role: 'admin',
      userName: session.name,
      action: 'artisan_update',
      description: passwordHash
        ? `Admin updated artisan #${id} (including password)`
        : `Admin updated artisan #${id}`,
    });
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
