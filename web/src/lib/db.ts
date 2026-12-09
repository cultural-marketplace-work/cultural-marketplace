// Dual data layer:
//  - DATABASE_URL set  -> real Postgres (Supabase) via `postgres` driver
//  - otherwise         -> in-memory demo store seeded from the legacy dump
// Both backends implement the same call surface, so route handlers are
// written once against `db.*`.

import bcrypt from 'bcryptjs';
import { sql, tsString, parseJsonish } from './dbPg';
import { cached, invalidate } from './cache';
import { getDemoProfilePicture } from './demoProfilePictures';
import { getDemoTutorialGallery, removeDemoTutorialGallery } from './demoTutorialImages';
import { normalizeTutorialLearningOutcomes } from './tutorialLearningOutcomes';
import { ARTISAN_CEB_TRANSLATIONS } from './artisanTranslations';
import {
  seedUsers, seedArtisans, seedCategories, seedProducts,
  seedOrders, seedOrderItems, seedNotifications, seedSettings, normalizeBcrypt,
  DEMO_PASSWORD_HASH, DEMO_ACCOUNTS,
} from './seed';
import type {
  Product, Artisan, Order, OrderItem, CartItem, Notification,
  ChatMessage, ActivityLog, SessionUser, Role,
  ProductReview,
} from './types';

const DATABASE_URL = process.env.DATABASE_URL || '';
export const usingPostgres = DATABASE_URL.length > 0;

// Pool is created once in dbPg.ts (globalThis singleton) and shared here.

// ---------------------------------------------------------------------------
// Demo store (mutable mirror of the seed data)
// ---------------------------------------------------------------------------
interface DemoRow {
  users: Array<(typeof seedUsers)[number] & { bio?: string | null; is_verified?: boolean; account_deleted_at?: string | null }>;
  artisans: Array<Artisan & { password: string; dob?: string | null; id_document_path?: string | null; id_document_back_path?: string | null; business_name?: string | null }>;
  categories: (typeof seedCategories)[number][];
  products: Product[];
  cart_items: (CartItem & { attendee_for?: string; attendee_contact?: string | null; attendee_note?: string | null })[];
  orders: (Order & { paymongo_link_id?: string | null })[];
  order_items: OrderItem[];
  order_item_status_history: Array<{ order_item_id: number; status: string; changed_at: string }>;
  chat_conversations: Array<{ id: number; customer_id: number; artisan_id: number; product_id: number | null; last_message_at: string; created_at: string }>;
  chat_messages: ChatMessage[];
  notifications: Notification[];
  activity_logs: ActivityLog[];
  shipments: import('./types').Shipment[];
  settings: Record<string, string>;
  pending: Map<string, { name: string; phone: string; password: string; otp: string; preferred_language: 'en' | 'ceb'; expires: number; attempts: number }>;
}

export { demo };
function demo(): DemoRow {
  const g = globalThis as unknown as { __cmDemoStore?: DemoRow };
  if (!g.__cmDemoStore) {
    const s: DemoRow = {
      shipments: [],
      users: [
        ...seedUsers.map((u) => ({ ...u })),
        // demo accounts (password: demo1234) for preview exploration.
        { id: 9001, name: 'mark john (demo)', email: 'customer@demo.local', password: DEMO_PASSWORD_HASH, role: 'customer' as const, location: 'Bunawan, Agusan del Sur', phone: '09000000000', profile_picture: null },
        { id: 9002, name: 'System Administrator (demo)', email: 'admin@demo.local', password: DEMO_PASSWORD_HASH, role: 'admin' as const, location: null, phone: null, profile_picture: null },
      ],
      artisans: seedArtisans.map((a) => ({
        ...a,
        email: a.id === 10 ? 'artisan@demo.local' : a.email,
        password: a.id === 10 ? DEMO_PASSWORD_HASH : normalizeBcrypt('$2y$10$WTjCe4wDxRU8vpzZwbKxDukonvNxyEuIG44xSUt.NEH2ELqY8pS46'),
        dob: '2002-01-29',
      })),
      categories: seedCategories.map((c) => ({ ...c })),
      products: seedProducts.map((p) => ({ ...p, product_gallery: p.product_gallery ?? null })),
      cart_items: [],
      orders: seedOrders.map((o) => ({ ...o, paymongo_link_id: null, notes: null })) as DemoRow['orders'],
      order_items: seedOrderItems.map((o) => ({
        ...o,
        attendee_for: 'self', attendee_name: null, attendee_contact: null, attendee_note: null,
        ticket_code: o.purchase_type === 'workshop' ? `TKT-${o.id}` : null,
        review_rating: null, review_comment: null, reviewed_at: null,
      })) as OrderItem[],
      order_item_status_history: [],
      chat_conversations: [
        { id: 1, customer_id: 1, artisan_id: 10, product_id: 17, last_message_at: new Date(Date.now() - 3600_000).toISOString(), created_at: new Date(Date.now() - 7200_000).toISOString() },
      ],
      chat_messages: [
        { id: 1, conversation_id: 1, sender_role: 'customer', message: 'Hi! Is this basket still available in size M?', product_id: 17, product_name: 'Handwoven Rattan Basket', reply_to_message_id: null, reply_to_message: null, reply_to_sender_role: null, read_at: new Date().toISOString(), created_at: new Date(Date.now() - 3600_000).toISOString() },
      ],
      notifications: seedNotifications.map((n) => n.user_role === 'artisan'
        ? { ...n, user_id: null, artisan_id: n.user_id }
        : { ...n, artisan_id: null }),
      activity_logs: [
        { id: 1, user_id: 8, user_role: 'admin', user_name: 'System Administrator', action: 'login', description: 'Administrator logged in', created_at: new Date().toISOString() },
      ],
      settings: { ...seedSettings },
      pending: new Map(),
    };
    for (const item of s.order_items) {
      s.order_item_status_history.push({
        order_item_id: item.id,
        status: item.status,
        changed_at: s.orders.find((order) => order.id === item.order_id)?.created_at ?? new Date().toISOString(),
      });
    }
    g.__cmDemoStore = s;
  } else if (!g.__cmDemoStore.order_item_status_history) {
    g.__cmDemoStore.order_item_status_history = g.__cmDemoStore.order_items.map((item) => ({
      order_item_id: item.id,
      status: item.status,
      changed_at: g.__cmDemoStore!.orders.find((order) => order.id === item.order_id)?.created_at ?? new Date().toISOString(),
    }));
  }
  return g.__cmDemoStore;
}

export const store = usingPostgres ? null : demo();

export { DEMO_ACCOUNTS };

// Barrel re-export: admin/customer/artisan extension functions live in
// adminDb.ts but are exposed through '@/lib/db' for a single import surface.
export * from './adminDb';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}
export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  try {
    return await bcrypt.compare(plain, normalizeBcrypt(hash));
  } catch {
    return false;
  }
}

function num(v: unknown): number {
  return typeof v === 'number' ? v : Number(v ?? 0);
}

function recordDemoOrderItemStatus(orderItemId: number, status: string, changedAt = new Date().toISOString()): void {
  const previous = [...store!.order_item_status_history]
    .reverse()
    .find((event) => event.order_item_id === orderItemId);
  if (previous?.status === status) return;
  store!.order_item_status_history.push({ order_item_id: orderItemId, status, changed_at: changedAt });
}

// ---------------------------------------------------------------------------
// Auth / users
// ---------------------------------------------------------------------------
export async function findUserByEmail(email: string): Promise<(SessionUser & { password: string }) | null> {
  if (usingPostgres) {
    const rows = await sql`select id, name, email, password, role, profile_picture from users where lower(email) = ${email.toLowerCase()} and role in ('customer', 'admin') and account_deleted_at is null limit 1`;
    if (!rows.length) {
      const a = await sql`select id, name, email, password, profile_picture, verification_status from artisans where lower(email) = ${email.toLowerCase()} and account_deleted_at is null limit 1`;
      if (!a.length) return null;
      const ar = a[0] as Record<string, unknown>;
      return { id: num(ar.id), name: String(ar.name), email: String(ar.email), password: String(ar.password), role: 'artisan' as Role, profile_picture: (ar.profile_picture as string) ?? null };
    }
    const r = rows[0] as Record<string, unknown>;
    return { id: num(r.id), name: String(r.name), email: String(r.email), password: String(r.password), role: String(r.role) as Role, profile_picture: (r.profile_picture as string) ?? null };
  }
  const u = store!.users.find((x) => x.email.toLowerCase() === email.toLowerCase() && x.role !== 'artisan' && !x.account_deleted_at);
  if (!u) {
    const a = store!.artisans.find((x) => x.email.toLowerCase() === email.toLowerCase() && !x.account_deleted_at);
    if (a) return { id: a.id, name: a.name, email: a.email, password: a.password, role: 'artisan', profile_picture: a.profile_picture };
    return null;
  }
  return { id: u.id, name: u.name, email: u.email, password: u.password, role: u.role, profile_picture: u.profile_picture ?? null };
}

export async function isEmailRegistered(email: string): Promise<boolean> {
  const normalizedEmail = email.trim().toLowerCase();
  if (usingPostgres) {
    const rows = await sql`select exists (
      select 1 from users where lower(email) = ${normalizedEmail}
      union all
      select 1 from artisans where lower(email) = ${normalizedEmail}
    ) as registered`;
    return Boolean((rows[0] as { registered: boolean }).registered);
  }
  return store!.users.some((user) => user.email.toLowerCase() === normalizedEmail) ||
    store!.artisans.some((artisan) => artisan.email.toLowerCase() === normalizedEmail);
}

export async function getUser(id: number): Promise<(SessionUser & { phone?: string | null; location?: string | null; bio?: string | null }) | null> {
  if (usingPostgres) {
    const rows = await sql`select id, name, email, role, profile_picture, phone, location, bio from users where id = ${id} and role in ('customer', 'admin') and account_deleted_at is null limit 1`;
    if (!rows.length) return null;
    const r = rows[0] as Record<string, unknown>;
    return {
      id: num(r.id), name: String(r.name), email: String(r.email), role: String(r.role) as Role,
      profile_picture: (r.profile_picture as string) ?? null,
      phone: (r.phone as string) ?? null, location: (r.location as string) ?? null, bio: (r.bio as string) ?? null,
    };
  }
  const u = store!.users.find((x) => x.id === id && x.role !== 'artisan' && !x.account_deleted_at);
  if (!u) return null;
  const profilePicture = await getDemoProfilePicture(id);
  return {
    ...u,
    profile_picture: profilePicture ?? u.profile_picture ?? null,
    phone: u.phone ?? null,
    location: u.location ?? null,
    bio: u.bio ?? null,
  };
}

export async function updateAdminProfile(id: number, p: { name?: string; phone?: string }): Promise<void> {
  if (usingPostgres) {
    await sql`update users set
      name = coalesce(${p.name ?? null}, name),
      phone = coalesce(${p.phone ?? null}, phone)
      where id = ${id} and role = 'admin'`;
    return;
  }
  const admin = store!.users.find((user) => user.id === id && user.role === 'admin');
  if (admin) Object.assign(admin, Object.fromEntries(Object.entries(p).filter(([, value]) => value !== undefined)));
}

export async function isAccountActive(id: number, role: Role, email?: string): Promise<boolean> {
  if (usingPostgres) {
    if (role === 'artisan') {
      const rows = email
        ? await sql`select exists (select 1 from artisans where lower(email) = ${email.toLowerCase()} and account_deleted_at is null) as active`
        : await sql`select exists (select 1 from artisans where id = ${id} and account_deleted_at is null) as active`;
      return Boolean((rows[0] as { active: boolean }).active);
    }
    const rows = await sql`select exists (
      select 1 from users where id = ${id} and role = ${role} and account_deleted_at is null
    ) as active`;
    return Boolean((rows[0] as { active: boolean }).active);
  }
  if (role === 'artisan') {
    const artisan = email
      ? store!.artisans.find((entry) => entry.email.toLowerCase() === email.toLowerCase())
      : store!.artisans.find((entry) => entry.id === id);
    return Boolean(artisan && !artisan.account_deleted_at);
  }
  return store!.users.some((user) => user.id === id && user.role === role && !user.account_deleted_at);
}
export async function createCustomer(input: { name: string; email: string; password: string; phone: string; location?: string }): Promise<number> {
  if (usingPostgres) {
    const rows = await sql`insert into users (name, email, password, role, phone, location, is_verified)
      values (${input.name}, ${input.email}, ${input.password}, 'customer', ${input.phone}, ${input.location ?? null}, true)
      returning id`;
    return num(rows[0].id);
  }
  const id = Math.max(0, ...store!.users.map((u) => u.id)) + 1;
  store!.users.push({ id, name: input.name, email: input.email, password: input.password, role: 'customer', location: input.location ?? null, phone: input.phone, profile_picture: null });
  return id;
}

export async function createUnverifiedArtisan(input: {
  name: string; email: string; password: string; phone: string; preferred_language?: 'en' | 'ceb';
}): Promise<number> {
  if (usingPostgres) {
    const rows = await sql`insert into artisans (name, email, password, phone, preferred_language, verification_status, application_submitted)
      values (${input.name}, ${input.email}, ${input.password}, ${input.phone}, ${input.preferred_language ?? 'en'}, 'pending', false)
      returning id`;
    invalidate('artisans*');
    invalidate('admin:stats');
    return num(rows[0].id);
  }

  const id = Math.max(0, ...store!.artisans.map((artisan) => artisan.id)) + 1;
  store!.artisans.push({
    id, name: input.name, email: input.email, password: input.password, phone: input.phone,
    location: null, craft_type: null, business_name: null, bio: null, profile_picture: null,
    preferred_language: input.preferred_language ?? 'en',
    verification_status: 'pending', application_submitted: false,
  });
  invalidate('artisans*');
  invalidate('admin:stats');
  return id;
}

export async function createArtisan(input: {
  name: string; email: string; password: string; phone: string; location: string;
  craft_type: string; business_name?: string; id_number: string; id_type: string; dob?: string;
  id_expiry_date?: string | null; id_expiry_checked?: boolean;
  indigenous_affiliation?: string; affiliation_document_path?: string | null;
  id_document_path?: string | null; id_document_back_path?: string | null;
  product_sample_1_path?: string | null; product_sample_2_path?: string | null;
  product_sample_paths?: string[] | null;
  selfie_path?: string | null; face_matched?: boolean | null; face_confidence?: number | null;
  duplicate_face_match?: boolean | null; liveness_status: 'passed' | 'manual_review';
  liveness_challenges: string[]; liveness_verified_at?: string | null;
  registration_notes?: string | null;
  verification_status?: Artisan['verification_status'];
  verification_criteria?: NonNullable<Artisan['verification_criteria']>;
  verification_decision?: NonNullable<Artisan['verification_decision']>;
}): Promise<number> {
  const dob = input.dob?.trim() || null;
  const idExpiryDate = input.id_expiry_date?.trim() || null;
  const idExpiryChecked = input.id_expiry_checked ?? false;
  const verificationStatus = input.verification_status ?? 'pending';
  const verificationDecision = input.verification_decision ?? 'manual_review';
  const verificationCriteria = JSON.stringify(input.verification_criteria ?? []);
  if (usingPostgres) {
    const id = await sql.begin(async (tx) => {
      const existing = await tx`select id from artisans where lower(email) = ${input.email.toLowerCase()} limit 1`;
      if (existing.length) {
        const artisanId = num(existing[0].id);
        await tx`update artisans set
          name = ${input.name}, phone = ${input.phone}, location = ${input.location},
          craft_type = ${input.craft_type}, business_name = ${input.business_name ?? null},
          id_number = ${input.id_number.trim() || null}, id_type = ${input.id_type}, dob = ${dob},
          id_expiry_date = ${idExpiryDate}, id_expiry_checked = ${idExpiryChecked},
          indigenous_affiliation = ${input.indigenous_affiliation ?? null},
          affiliation_document_path = ${input.affiliation_document_path ?? null},
          id_document_path = ${input.id_document_path ?? null}, id_document_back_path = ${input.id_document_back_path ?? null},
          product_sample_1_path = ${input.product_sample_1_path ?? null},
          product_sample_2_path = ${input.product_sample_2_path ?? null},
          product_sample_paths = ${JSON.stringify(input.product_sample_paths ?? [])}::jsonb,
          selfie_path = ${input.selfie_path ?? null},
          verification_status = ${verificationStatus}, application_submitted = true
          where id = ${artisanId}`;
        await tx`insert into artisan_verification_results
          (artisan_id, face_matched, face_confidence, duplicate_face_match, liveness_status, liveness_challenges, liveness_verified_at, registration_notes, verification_criteria, verification_decision)
          values (${artisanId}, ${input.face_matched ?? null}, ${input.face_confidence ?? null}, ${input.duplicate_face_match ?? null},
            ${input.liveness_status}, ${JSON.stringify(input.liveness_challenges)}::jsonb, ${input.liveness_verified_at ?? null},
            ${input.registration_notes ?? null}, ${verificationCriteria}::jsonb, ${verificationDecision})
          on conflict (artisan_id) do update set
            face_matched = excluded.face_matched, face_confidence = excluded.face_confidence,
            duplicate_face_match = excluded.duplicate_face_match, liveness_status = excluded.liveness_status,
            liveness_challenges = excluded.liveness_challenges, liveness_verified_at = excluded.liveness_verified_at,
            registration_notes = excluded.registration_notes, verification_criteria = excluded.verification_criteria,
            verification_decision = excluded.verification_decision`;
        return artisanId;
      }
      const rows = await tx`insert into artisans (name, email, password, phone, location, craft_type, business_name, id_number, id_type, dob, id_expiry_date, id_expiry_checked, indigenous_affiliation, affiliation_document_path, id_document_path, id_document_back_path, product_sample_1_path, product_sample_2_path, product_sample_paths, selfie_path, verification_status, application_submitted)
        values (${input.name}, ${input.email}, ${input.password}, ${input.phone}, ${input.location}, ${input.craft_type}, ${input.business_name ?? null}, ${input.id_number.trim() || null}, ${input.id_type}, ${dob}, ${idExpiryDate}, ${idExpiryChecked}, ${input.indigenous_affiliation ?? null}, ${input.affiliation_document_path ?? null}, ${input.id_document_path ?? null}, ${input.id_document_back_path ?? null}, ${input.product_sample_1_path ?? null}, ${input.product_sample_2_path ?? null}, ${JSON.stringify(input.product_sample_paths ?? [])}::jsonb, ${input.selfie_path ?? null}, ${verificationStatus}, true)
        returning id`;
      const artisanId = num(rows[0].id);
      await tx`insert into artisan_verification_results
        (artisan_id, face_matched, face_confidence, duplicate_face_match, liveness_status, liveness_challenges, liveness_verified_at, registration_notes, verification_criteria, verification_decision)
        values (${artisanId}, ${input.face_matched ?? null}, ${input.face_confidence ?? null}, ${input.duplicate_face_match ?? null},
          ${input.liveness_status}, ${JSON.stringify(input.liveness_challenges)}::jsonb, ${input.liveness_verified_at ?? null},
          ${input.registration_notes ?? null}, ${verificationCriteria}::jsonb, ${verificationDecision})`;
      return artisanId;
    });
    invalidate('artisans*');
    invalidate('admin:stats');
    return id;
  }
  const existing = store!.artisans.find((artisan) => artisan.email.toLowerCase() === input.email.toLowerCase());
  if (existing) {
    Object.assign(existing, {
      name: input.name, phone: input.phone, location: input.location, craft_type: input.craft_type,
      business_name: input.business_name ?? null, id_number: input.id_number.trim() || null, id_type: input.id_type,
      dob, id_expiry_date: idExpiryDate, id_expiry_checked: idExpiryChecked,
      indigenous_affiliation: input.indigenous_affiliation ?? null,
      affiliation_document_path: input.affiliation_document_path ?? null,
      id_document_path: input.id_document_path ?? null, id_document_back_path: input.id_document_back_path ?? null,
      product_sample_1_path: input.product_sample_1_path ?? null,
      product_sample_2_path: input.product_sample_2_path ?? null, product_sample_paths: input.product_sample_paths ?? [],
      selfie_path: input.selfie_path ?? null,
      face_matched: input.face_matched ?? null, face_confidence: input.face_confidence ?? null,
      duplicate_face_match: input.duplicate_face_match ?? null, liveness_status: input.liveness_status,
      liveness_challenges: input.liveness_challenges, liveness_verified_at: input.liveness_verified_at ?? null,
      registration_notes: input.registration_notes ?? null, verification_status: verificationStatus, application_submitted: true,
      verification_criteria: input.verification_criteria ?? [], verification_decision: verificationDecision,
    });
    invalidate('artisans*');
    invalidate('admin:stats');
    return existing.id;
  }
  const id = Math.max(0, ...store!.artisans.map((a) => a.id)) + 1;
  store!.artisans.push({
    id, name: input.name, email: input.email, password: input.password, phone: input.phone,
    location: input.location, craft_type: input.craft_type, business_name: input.business_name ?? null,
    bio: null, profile_picture: null, verification_status: verificationStatus,
    application_submitted: true,
    id_type: input.id_type,
    id_expiry_date: idExpiryDate, id_expiry_checked: idExpiryChecked,
    duplicate_face_match: input.duplicate_face_match ?? null,
    liveness_status: input.liveness_status,
    liveness_challenges: input.liveness_challenges,
    liveness_verified_at: input.liveness_verified_at ?? null,
    id_document_path: input.id_document_path ?? null, id_document_back_path: input.id_document_back_path ?? null,
    indigenous_affiliation: input.indigenous_affiliation ?? null,
    affiliation_document_path: input.affiliation_document_path ?? null,
    product_sample_1_path: input.product_sample_1_path ?? null, product_sample_2_path: input.product_sample_2_path ?? null,
    product_sample_paths: input.product_sample_paths ?? [],
    selfie_path: input.selfie_path ?? null, face_matched: input.face_matched ?? null,
    face_confidence: input.face_confidence ?? null, registration_notes: input.registration_notes ?? null,
    verification_criteria: input.verification_criteria ?? [], verification_decision: verificationDecision,
    dob,
  });
  invalidate('artisans*');
  invalidate('admin:stats');
  return id;
}

export async function appendArtisanRegistrationNote(id: number, note: string): Promise<void> {
  if (usingPostgres) {
    await sql`update artisan_verification_results
      set registration_notes = concat_ws(' ', nullif(registration_notes, ''), ${note})
      where artisan_id = ${id}`;
    invalidate('artisans*');
    return;
  }
  const artisan = store!.artisans.find((entry) => entry.id === id);
  if (artisan) artisan.registration_notes = [artisan.registration_notes, note].filter(Boolean).join(' ');
}

// ---------------------------------------------------------------------------
// Pending registrations (OTP)
// ---------------------------------------------------------------------------
export async function putPendingRegistration(email: string, data: { name: string; phone: string; password: string; otp: string; preferred_language?: 'en' | 'ceb'; ttlMinutes: number }): Promise<void> {
  const expires = Date.now() + data.ttlMinutes * 60_000;
  const preferredLanguage = data.preferred_language ?? 'en';
  if (usingPostgres) {
    await sql`insert into pending_registrations (email, name, phone, password, otp_code, otp_expires, attempts, preferred_language)
      values (${email.toLowerCase()}, ${data.name}, ${data.phone}, ${data.password}, ${data.otp}, ${new Date(expires).toISOString()}, 0, ${preferredLanguage})
      on conflict (email) do update set name = excluded.name, phone = excluded.phone,
        password = excluded.password, otp_code = excluded.otp_code, otp_expires = excluded.otp_expires,
        attempts = 0, preferred_language = excluded.preferred_language`;
    return;
  }
  store!.pending.set(email.toLowerCase(), { name: data.name, phone: data.phone, password: data.password, otp: data.otp, preferred_language: preferredLanguage, expires, attempts: 0 });
}

export async function takePendingRegistration(email: string): Promise<{ name: string; phone: string; password: string; otp: string; preferred_language: 'en' | 'ceb'; expires: number } | null> {
  if (usingPostgres) {
    const rows = await sql`select name, phone, password, otp_code, otp_expires, preferred_language from pending_registrations where email = ${email.toLowerCase()} limit 1`;
    if (!rows.length) return null;
    const r = rows[0] as Record<string, unknown>;
    return { name: String(r.name), phone: String(r.phone), password: String(r.password), otp: String(r.otp_code), preferred_language: r.preferred_language === 'ceb' ? 'ceb' : 'en', expires: new Date(String(r.otp_expires)).getTime() };
  }
  const p = store!.pending.get(email.toLowerCase());
  return p ? { name: p.name, phone: p.phone, password: p.password, otp: p.otp, preferred_language: p.preferred_language, expires: p.expires } : null;
}

export async function listArtisanUiTranslations(language: 'en' | 'ceb'): Promise<Record<string, string>> {
  if (language === 'en') return {};
  if (!usingPostgres) return { ...ARTISAN_CEB_TRANSLATIONS };
  return cached(`artisan-ui-translations:${language}`, async () => {
    const rows = await sql`select source_text, translated_text from artisan_ui_translations where language_code = ${language}`;
    return {
      ...ARTISAN_CEB_TRANSLATIONS,
      ...Object.fromEntries(rows.map((row) => [String(row.source_text), String(row.translated_text)])),
    };
  }, 15 * 60_000);
}

export async function deletePendingRegistration(email: string): Promise<void> {
  if (usingPostgres) {
    await sql`delete from pending_registrations where email = ${email.toLowerCase()}`;
    return;
  }
  store!.pending.delete(email.toLowerCase());
}

// ---------------------------------------------------------------------------
// Marketplace reads
// ---------------------------------------------------------------------------
export async function getSettings(): Promise<Record<string, string>> {
  return cached('settings', async () => {
    if (usingPostgres) {
      const rows = await sql`select key, value from settings`;
      return Object.fromEntries(rows.map((r) => [String((r as Record<string, unknown>).key), String((r as Record<string, unknown>).value)]));
    }
    return { ...store!.settings };
  });
}

export async function listCategories(type?: 'product' | 'experience'): Promise<Array<{ id: number; name: string; type: string }>> {
  return cached(`categories:${type ?? 'all'}`, async () => {
    if (usingPostgres) {
      const rows = type === 'product'
        ? await sql`select id, name, type from categories where type = 'product' order by name`
        : type === 'experience'
          ? await sql`select id, name, type from categories where type = 'experience' order by name`
          : await sql`select id, name, type from categories order by name`;
      return rows as unknown as Array<{ id: number; name: string; type: string }>;
    }
    return store!.categories.filter((c) => !type || c.type === type).map((c) => ({ ...c }));
  });
}

function mapProduct(r: Record<string, unknown>): Product {
  const tutorialDetails = parseJsonish<Product['tutorial_details']>(r.tutorial_details);
  return {
    id: num(r.id), artisan_id: num(r.artisan_id), name: String(r.name), description: (r.description as string) ?? null,
    price: num(r.price), stock_quantity: num(r.stock_quantity), category: (r.category as string) ?? null,
    image_path: (r.image_path as string) ?? null, product_gallery: parseJsonish<string[]>(r.product_gallery),
    video_path: (r.video_path as string) ?? null, status: r.status as Product['status'],
    nfc_tag_id: (r.nfc_tag_id as string) ?? null, nfc_tag_status: (r.nfc_tag_status as string) ?? null,
    has_tutorial: Boolean(r.has_tutorial), tutorial_title: (r.tutorial_title as string) ?? null,
    tutorial_description: (r.tutorial_description as string) ?? null,
    tutorial_dates: parseJsonish<Product['tutorial_dates']>(r.tutorial_dates),
    tutorial_price: r.tutorial_price == null ? null : num(r.tutorial_price),
    tutorial_capacity: r.tutorial_capacity == null ? null : num(r.tutorial_capacity),
    tutorial_location: (r.tutorial_location as string) ?? null,
    tutorial_lat: r.tutorial_lat == null ? null : num(r.tutorial_lat),
    tutorial_lng: r.tutorial_lng == null ? null : num(r.tutorial_lng),
    tutorial_fee_type: (r.tutorial_fee_type as Product['tutorial_fee_type']) ?? null,
    tutorial_learnings: r.tutorial_learnings == null ? null : normalizeTutorialLearningOutcomes(r.tutorial_learnings),
    tutorial_things_to_bring: (r.tutorial_things_to_bring as string | null) ?? null,
    tutorial_gallery: parseJsonish<string[]>(r.tutorial_gallery),
    tutorial_details: tutorialDetails && Object.keys(tutorialDetails).length > 0 ? tutorialDetails : null,
    tutorial_status: (r.tutorial_status as Product['tutorial_status']) ?? null,
    materials_used: (r.materials_used as string) ?? null,
    has_variations: Boolean(r.has_variations), variation_pricing: Boolean(r.variation_pricing),
    variations_data: parseJsonish<Product['variations_data']>(r.variations_data),
    created_at: tsString(r.created_at) ?? new Date().toISOString(),
  };
}


export async function listActiveProducts(opts?: { category?: string; search?: string; artisanId?: number; workshopOnly?: boolean }): Promise<Product[]> {
  const isDefault = !opts?.category && !opts?.search && !opts?.artisanId && !opts?.workshopOnly;
  if (isDefault) {
    return cached('products:active:default', () => queryActiveProducts(opts), 25_000);
  }
  return queryActiveProducts(opts);
}

async function queryActiveProducts(opts?: { category?: string; search?: string; artisanId?: number; workshopOnly?: boolean }): Promise<Product[]> {
  if (usingPostgres) {
    const rows = await sql`
      select p.* from products p
      join artisans a on a.id = p.artisan_id
      where p.status = 'active' and a.verification_status = 'approved'
        and (${opts?.category ?? null}::text is null or p.category = ${opts?.category ?? null})
        and (${opts?.artisanId ?? null}::bigint is null or p.artisan_id = ${opts?.artisanId ?? null})
        and (${opts?.workshopOnly ?? false}::boolean = false or p.has_tutorial = true)
        and (${opts?.search ?? null}::text is null or p.name ilike '%' || ${opts?.search ?? null} || '%' or p.description ilike '%' || ${opts?.search ?? null} || '%')
      order by p.created_at desc limit 100`;
    return (rows as unknown as Record<string, unknown>[]).map(mapProduct);
  }
  const approved = new Set(store!.artisans.filter((a) => a.verification_status === 'approved').map((a) => a.id));
  let list = store!.products.filter((p) => p.status === 'active' && approved.has(p.artisan_id));
  if (opts?.category) list = list.filter((p) => p.category === opts.category);
  if (opts?.artisanId) list = list.filter((p) => p.artisan_id === opts.artisanId);
  if (opts?.workshopOnly) list = list.filter((p) => p.has_tutorial);
  if (opts?.search) {
    const s = opts.search.toLowerCase();
    list = list.filter((p) => p.name.toLowerCase().includes(s) || (p.description ?? '').toLowerCase().includes(s));
  }
  return list;
}

export async function listAllProducts(): Promise<Product[]> {
  if (usingPostgres) {
    const rows = await sql`select * from products order by created_at desc`;
    return (rows as unknown as Record<string, unknown>[]).map(mapProduct);
  }
  return [...store!.products].sort((a, b) => b.id - a.id);
}

export async function getProduct(id: number): Promise<Product | null> {
  const product = await cached(`product:${id}`, async () => {
    if (usingPostgres) {
      const rows = await sql`select * from products where id = ${id} limit 1`;
      return rows.length ? mapProduct(rows[0] as unknown as Record<string, unknown>) : null;
    }
    const p = store!.products.find((x) => x.id === id);
    return p ?? null;
  }, 30_000);
  if (!product || usingPostgres) return product;

  const tutorialGallery = await getDemoTutorialGallery(id);
  return tutorialGallery ? { ...product, tutorial_gallery: tutorialGallery } : product;
}

export async function getProductByNfc(tagId: string): Promise<Product | null> {
  if (usingPostgres) {
    const rows = await sql`select * from products where nfc_tag_id = ${tagId} limit 1`;
    return rows.length ? mapProduct(rows[0] as unknown as Record<string, unknown>) : null;
  }
  return store!.products.find((x) => x.nfc_tag_id === tagId) ?? null;
}

export async function listArtisanProducts(artisanId: number): Promise<Product[]> {
  if (usingPostgres) {
    const rows = await sql`select * from products where artisan_id = ${artisanId} order by created_at desc`;
    return (rows as unknown as Record<string, unknown>[]).map(mapProduct);
  }
  return store!.products.filter((p) => p.artisan_id === artisanId).sort((a, b) => b.id - a.id);
}

function mapArtisan(r: Record<string, unknown>): Artisan {
  return {
    id: num(r.id), name: String(r.name), email: String(r.email),
    preferred_language: r.preferred_language === 'ceb' ? 'ceb' : 'en',
    business_name: (r.business_name as string) ?? null, craft_type: (r.craft_type as string) ?? null,
    location: (r.location as string) ?? null, bio: (r.bio as string) ?? null,
    profile_picture: (r.profile_picture as string) ?? null,
    id_type: (r.id_type as string) ?? null,
    duplicate_face_match: (r.duplicate_face_match as boolean) ?? null,
    liveness_status: (r.liveness_status as Artisan['liveness_status']) ?? null,
    liveness_challenges: (r.liveness_challenges as string[]) ?? null,
    liveness_verified_at: r.liveness_verified_at == null ? null : String(r.liveness_verified_at),
    verification_status: r.verification_status as Artisan['verification_status'],
    application_submitted: r.application_submitted !== false,
    phone: (r.phone as string) ?? null,
  };
}

export async function listApprovedArtisans(): Promise<Artisan[]> {
  return cached('artisans:approved', async () => {
    if (usingPostgres) {
      const rows = await sql`select * from artisans where verification_status = 'approved' and account_deleted_at is null order by name`;
      return (rows as unknown as Record<string, unknown>[]).map(mapArtisan);
    }
    return store!.artisans.filter((a) => a.verification_status === 'approved' && !a.account_deleted_at);
  });
}

export async function getArtisan(id: number): Promise<Artisan | null> {
  return cached(`artisan:${id}`, async () => {
    if (usingPostgres) {
      const rows = await sql`select * from artisans where id = ${id} and account_deleted_at is null limit 1`;
      return rows.length ? mapArtisan(rows[0] as unknown as Record<string, unknown>) : null;
    }
    const a = store!.artisans.find((x) => x.id === id && !x.account_deleted_at);
    return a ? { ...a } : null;
  }, 60_000);
}

/** Phone number on a user account (used for shipment recipient contact). */
export async function getUserPhone(userId: number): Promise<string | null> {
  if (usingPostgres) {
    const rows = await sql`select phone from users where id = ${userId} limit 1`;
    return rows.length ? ((rows[0] as { phone?: string | null }).phone ?? null) : null;
  }
  return store!.users.find((u) => u.id === userId)?.phone ?? null;
}

/** Demo-mode helper: update product media and optional variation image data. */
export function updateProductMediaDemo(
  productId: number,
  imagePath: string | null,
  gallery: string[] | null,
  variations?: Product['variations_data']
): void {
  const p = store!.products.find((x) => x.id === productId);
  if (p) {
    p.image_path = imagePath;
    p.product_gallery = gallery;
    if (variations !== undefined) p.variations_data = variations;
  }
}

export function updateTutorialMediaDemo(productId: number, gallery: string[] | null): void {
  const p = store!.products.find((x) => x.id === productId);
  if (p) p.tutorial_gallery = gallery;
}

export async function getArtisanByEmail(email: string): Promise<Artisan | null> {
  if (usingPostgres) {
    const rows = await sql`select * from artisans where lower(email) = ${email.toLowerCase()} and account_deleted_at is null limit 1`;
    return rows.length ? mapArtisan(rows[0] as unknown as Record<string, unknown>) : null;
  }
  return store!.artisans.find((a) => a.email.toLowerCase() === email.toLowerCase() && !a.account_deleted_at) ?? null;
}

export async function hasDuplicateArtisanIdNumber(idNumber: string, excludedArtisanId: number): Promise<boolean> {
  const normalized = idNumber.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!normalized) return false;
  if (usingPostgres) {
    const rows = await sql`
      select id from artisans
      where account_deleted_at is null and id <> ${excludedArtisanId}
        and regexp_replace(upper(coalesce(id_number, '')), '[^A-Z0-9]', '', 'g') = ${normalized}
      limit 1`;
    return rows.length > 0;
  }
  return store!.artisans.some((artisan) =>
    artisan.id !== excludedArtisanId &&
    !artisan.account_deleted_at &&
    (artisan.id_number ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '') === normalized,
  );
}

export async function listPendingArtisans(): Promise<Artisan[]> {
  if (usingPostgres) {
    const rows = await sql`select * from artisans where verification_status = 'pending' and application_submitted = true and account_deleted_at is null order by created_at desc`;
    return (rows as unknown as Record<string, unknown>[]).map(mapArtisan);
  }
  return store!.artisans.filter((a) => a.verification_status === 'pending' && a.application_submitted !== false && !a.account_deleted_at);
}

export async function setArtisanStatus(id: number, status: Artisan['verification_status']): Promise<void> {
  if (usingPostgres) {
    await sql`update artisans set verification_status = ${status} where id = ${id}`;
    invalidate('artisans*');
    invalidate(`artisan:${id}`);
    return;
  }
  const a = store!.artisans.find((x) => x.id === id);
  if (a) a.verification_status = status;
  invalidate(`artisan:${id}`);
}

// ---------------------------------------------------------------------------
// Cart
// ---------------------------------------------------------------------------
export async function getCart(customerId: number): Promise<Array<CartItem & { product: Product | null }>> {
  if (usingPostgres) {
    const rows = await sql`
      select c.*, to_jsonb(p) as product from cart_items c
      left join products p on p.id = c.product_id
      where c.customer_id = ${customerId} order by c.created_at desc`;
    return (rows as unknown as Record<string, unknown>[]).map((r) => ({
      id: num(r.id), customer_id: num(r.customer_id), product_id: num(r.product_id),
      purchase_type: r.purchase_type as CartItem['purchase_type'],
      attendee_for: (r.attendee_for as 'self' | 'others') ?? 'self',
      attendee_name: (r.attendee_name as string) ?? null,
      attendee_contact: (r.attendee_contact as string) ?? null,
      attendee_note: (r.attendee_note as string) ?? null,
      selected_session: (r.selected_session as CartItem['selected_session']) ?? null,
      quantity: num(r.quantity), selected_variant: (r.selected_variant as string) ?? null,
      product: r.product ? mapProduct(r.product as Record<string, unknown>) : null,
    }));
  }
  return store!.cart_items
    .filter((c) => c.customer_id === customerId)
    .map((c) => ({ ...c, product: store!.products.find((p) => p.id === c.product_id) ?? null }))
    .sort((a, b) => b.id - a.id);
}

export async function getCartCount(customerId: number): Promise<number> {
  return cached(`cart_count:${customerId}`, async () => {
    if (usingPostgres) {
      const rows = await sql`select coalesce(sum(quantity), 0) as count from cart_items where customer_id = ${customerId}`;
      return num(rows[0]?.count ?? 0);
    }
    return store!.cart_items
      .filter((c) => c.customer_id === customerId)
      .reduce((s, i) => s + i.quantity, 0);
  }, 15_000);
}

export async function getBookedSeatsCount(
  productId: number,
  selectedSession?: { date: string; time_start: string; time_end: string }
): Promise<number> {
  if (usingPostgres) {
    const rows = selectedSession
      ? await sql`select coalesce(sum(quantity), 0) as count from order_items
          where product_id = ${productId} and status <> 'cancelled' and status <> 'no_show'
          and selected_session->>'date' = ${selectedSession.date}
          and selected_session->>'time_start' = ${selectedSession.time_start}
          and selected_session->>'time_end' = ${selectedSession.time_end}`
      : await sql`select coalesce(sum(quantity), 0) as count from order_items where product_id = ${productId} and status <> 'cancelled' and status <> 'no_show'`;
    return num(rows[0]?.count ?? 0);
  }
  return store!.order_items
    .filter((x) => (
      x.product_id === productId
      && x.status !== 'cancelled'
      && x.status !== 'no_show'
      && (!selectedSession || (
        x.selected_session?.date === selectedSession.date
        && x.selected_session?.time_start === selectedSession.time_start
        && x.selected_session?.time_end === selectedSession.time_end
      ))
    ))
    .reduce((s, x) => s + x.quantity, 0);
}

export async function addToCart(item: {
  customerId: number; productId: number; purchaseType: CartItem['purchase_type'];
  quantity: number; selectedVariant?: string | null; selectedSession?: object | null;
  attendeeFor?: string; attendeeName?: string | null; attendeeContact?: string | null; attendeeNote?: string | null;
}): Promise<void> {
  invalidate(`cart_count:${item.customerId}`);
  // postgres.js JSON-serializes plain objects for jsonb params at runtime; the
  // cast only satisfies the driver's parameter typing.
  const sessionParam = (item.selectedSession ?? null) as unknown as string | null;
  if (usingPostgres) {
    await sql`insert into cart_items (customer_id, product_id, purchase_type, quantity, selected_variant, selected_session, attendee_for, attendee_name, attendee_contact, attendee_note)
      values (${item.customerId}, ${item.productId}, ${item.purchaseType}, ${item.quantity}, ${item.selectedVariant ?? null},
              ${sessionParam}, ${item.attendeeFor ?? 'self'},
              ${item.attendeeName ?? null}, ${item.attendeeContact ?? null}, ${item.attendeeNote ?? null})`;
    return;
  }
  store!.cart_items.push({
    id: Math.max(0, ...store!.cart_items.map((c) => c.id)) + 1,
    customer_id: item.customerId, product_id: item.productId, purchase_type: item.purchaseType,
    attendee_name: item.attendeeName ?? null, selected_session: (item.selectedSession as CartItem['selected_session']) ?? null,
    quantity: item.quantity, selected_variant: item.selectedVariant ?? null,
  });
}

export async function updateCartQty(customerId: number, itemId: number, quantity: number): Promise<void> {
  invalidate(`cart_count:${customerId}`);
  if (usingPostgres) {
    await sql`update cart_items set quantity = ${quantity} where id = ${itemId} and customer_id = ${customerId}`;
    return;
  }
  const c = store!.cart_items.find((x) => x.id === itemId && x.customer_id === customerId);
  if (c) c.quantity = quantity;
}

export async function removeFromCart(customerId: number, itemId: number): Promise<void> {
  invalidate(`cart_count:${customerId}`);
  if (usingPostgres) {
    await sql`delete from cart_items where id = ${itemId} and customer_id = ${customerId}`;
    return;
  }
  store!.cart_items = store!.cart_items.filter((x) => !(x.id === itemId && x.customer_id === customerId));
}

export async function clearCart(customerId: number, ids?: number[]): Promise<void> {
  invalidate(`cart_count:${customerId}`);
  if (usingPostgres) {
    if (ids?.length) await sql`delete from cart_items where customer_id = ${customerId} and id = any(${ids})`;
    else await sql`delete from cart_items where customer_id = ${customerId}`;
    return;
  }
  store!.cart_items = store!.cart_items.filter((x) => x.customer_id !== customerId || (ids ? !ids.includes(x.id) : false));
}

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------
function mapOrder(r: Record<string, unknown>): Order {
  return {
    id: num(r.id), customer_id: num(r.customer_id), total_amount: num(r.total_amount),
    status: String(r.status), payment_method: String(r.payment_method),
    payment_receipt: (r.payment_receipt as string) ?? null, payment_reference: (r.payment_reference as string) ?? null,
    shipping_address: (r.shipping_address as string) ?? null, notes: (r.notes as string) ?? null,
    created_at: tsString(r.created_at) ?? new Date().toISOString(),
  };
}

function mapOrderItem(r: Record<string, unknown>): OrderItem {
  return {
    id: num(r.id), order_id: num(r.order_id), product_id: num(r.product_id), artisan_id: num(r.artisan_id),
    product_name: String(r.product_name), purchase_type: r.purchase_type as OrderItem['purchase_type'],
    attendee_for: (r.attendee_for as string) ?? null,
    attendee_name: (r.attendee_name as string) ?? null,
    selected_session: (r.selected_session as OrderItem['selected_session']) ?? null,
    ticket_code: (r.ticket_code as string) ?? null, quantity: num(r.quantity), price: num(r.price),
    status: String(r.status ?? 'pending'), review_rating: r.review_rating == null ? null : num(r.review_rating),
    review_comment: (r.review_comment as string) ?? null,
    reviewed_at: (r.reviewed_at as string) ?? null,
    selected_variant: (r.selected_variant as string) ?? null,
    courier_name: (r.courier_name as string) ?? null,
    tracking_number: (r.tracking_number as string) ?? null,
  };
}

export async function createOrder(input: {
  customerId: number; total: number; paymentMethod: string; status: string;
  shippingAddress: string; notes?: string; items: Array<{
    productId: number; artisanId: number; productName: string; purchaseType: CartItem['purchase_type'];
    quantity: number; price: number; selectedVariant?: string | null; selectedSession?: object | null;
    attendeeFor?: string | null; attendeeName?: string | null;
  }>;
}): Promise<number> {
  if (usingPostgres) {
    const rows = await sql`insert into orders (customer_id, total_amount, status, payment_method, shipping_address, notes)
      values (${input.customerId}, ${input.total}, ${input.status}, ${input.paymentMethod}, ${input.shippingAddress}, ${input.notes ?? null})
      returning id`;
    const orderId = num(rows[0].id);
    for (const it of input.items) {
      await sql`insert into order_items (order_id, product_id, artisan_id, product_name, purchase_type, quantity, price, selected_variant, selected_session, attendee_for, attendee_name, ticket_code, status)
        values (${orderId}, ${it.productId}, ${it.artisanId}, ${it.productName}, ${it.purchaseType}, ${it.quantity}, ${it.price},
                ${it.selectedVariant ?? null}, ${(it.selectedSession ?? null) as unknown as string | null},
                ${it.attendeeFor ?? 'self'}, ${it.attendeeName ?? null},
                ${it.purchaseType !== 'product' ? 'TKT-' + Date.now() + '-' + it.productId : null},
                ${input.status === 'awaiting_payment' ? 'awaiting_payment' : 'pending'})`;
      // Legacy parity (CheckoutController): workshop bookings never touch
      // physical stock; only product/bundle lines deduct on order creation.
      if (it.purchaseType !== 'workshop') {
        await sql`update products set stock_quantity = greatest(0, stock_quantity - ${it.quantity}) where id = ${it.productId}`;
        // Variation-level stock: handles single or multi-attribute variation strings
        if (it.selectedVariant) {
          const vrows = await sql`select variations_data from products where id = ${it.productId}`;
          let variants: Array<{ name: string; stock: number; price: number; type: string; typeLabel: string }> | null = null;
          try { variants = typeof vrows[0].variations_data === 'string' ? JSON.parse(vrows[0].variations_data) : (vrows[0].variations_data as typeof variants); } catch { /* ignore */ }
          const matchingEntries = variants?.filter((v) =>
            `${v.typeLabel}: ${v.name}` === it.selectedVariant ||
            (it.selectedVariant && it.selectedVariant.includes(`${v.typeLabel}: ${v.name}`))
          );
          if (matchingEntries && matchingEntries.length > 0) {
            const updated = variants!.map((v) => (matchingEntries.includes(v) ? { ...v, stock: Math.max(0, v.stock - it.quantity) } : v));
            await sql`update products set variations_data = ${JSON.stringify(updated)}::jsonb where id = ${it.productId}`;
          }
        }
      }
    }
    return orderId;
  }
  const orderId = Math.max(0, ...store!.orders.map((o) => o.id)) + 1;
  store!.orders.push({
    id: orderId, customer_id: input.customerId, total_amount: input.total, status: input.status,
    payment_method: input.paymentMethod, shipping_address: input.shippingAddress, notes: input.notes ?? null,
    payment_receipt: null, payment_reference: null, paymongo_link_id: null, created_at: new Date().toISOString(),
  });
  for (const it of input.items) {
    const newItem: OrderItem = {
      id: Math.max(0, ...store!.order_items.map((i) => i.id)) + 1,
      order_id: orderId, product_id: it.productId, artisan_id: it.artisanId, product_name: it.productName,
      purchase_type: it.purchaseType, attendee_for: it.attendeeFor ?? 'self', attendee_name: it.attendeeName ?? null,
      selected_session: (it.selectedSession as OrderItem['selected_session']) ?? null,
      ticket_code: it.purchaseType !== 'product' ? `TKT-${Date.now()}-${it.productId}` : null,
      quantity: it.quantity, price: it.price, status: input.status === 'awaiting_payment' ? 'awaiting_payment' : 'pending',
      review_rating: null, review_comment: null, reviewed_at: null, selected_variant: it.selectedVariant ?? null,
    };
    store!.order_items.push(newItem);
    recordDemoOrderItemStatus(newItem.id, newItem.status);
    if (it.purchaseType !== 'workshop') {
      const p = store!.products.find((x) => x.id === it.productId);
      if (p) {
        p.stock_quantity = Math.max(0, p.stock_quantity - it.quantity);
        if (it.selectedVariant && Array.isArray(p.variations_data)) {
          const matching = p.variations_data.filter((v) =>
            `${v.typeLabel}: ${v.name}` === it.selectedVariant ||
            (it.selectedVariant && it.selectedVariant.includes(`${v.typeLabel}: ${v.name}`))
          );
          matching.forEach((entry) => {
            entry.stock = Math.max(0, entry.stock - it.quantity);
          });
        }
      }
    }
  }
  return orderId;
}

export async function getOrder(id: number): Promise<Order | null> {
  if (usingPostgres) {
    const rows = await sql`select * from orders where id = ${id} limit 1`;
    return rows.length ? mapOrder(rows[0] as unknown as Record<string, unknown>) : null;
  }
  const o = store!.orders.find((x) => x.id === id);
  return o ?? null;
}

export async function getOrderItems(orderId: number): Promise<OrderItem[]> {
  if (usingPostgres) {
    const rows = await sql`select * from order_items where order_id = ${orderId} order by id`;
    return (rows as unknown as Record<string, unknown>[]).map(mapOrderItem);
  }
  return store!.order_items.filter((x) => x.order_id === orderId);
}

/** Batched items for many orders — ONE query instead of one per order.
 *  Every order-items round-trip to Supabase costs ~100ms; pages that render
 *  item lists for N orders were paying N × 100ms (the classic N+1). */
export async function getOrderItemsForOrders(orderIds: number[]): Promise<Map<number, OrderItem[]>> {
  const map = new Map<number, OrderItem[]>();
  if (!orderIds.length) return map;
  if (usingPostgres) {
    const rows = await sql`select * from order_items where order_id = any(${orderIds}) order by id`;
    for (const raw of rows as unknown as Record<string, unknown>[]) {
      const item = mapOrderItem(raw);
      const list = map.get(item.order_id);
      if (list) list.push(item); else map.set(item.order_id, [item]);
    }
    return map;
  }
  for (const id of orderIds) {
    map.set(id, store!.order_items.filter((x) => x.order_id === id));
  }
  return map;
}

export async function listCustomerOrders(customerId: number): Promise<Order[]> {
  if (usingPostgres) {
    const rows = await sql`select * from orders where customer_id = ${customerId} order by created_at desc`;
    return (rows as unknown as Record<string, unknown>[]).map(mapOrder);
  }
  return store!.orders.filter((o) => o.customer_id === customerId).sort((a, b) => b.id - a.id);
}

export interface CustomerOrderItemProgress {
  id: number;
  status: string;
  shipment_status: string | null;
}

export async function listCustomerOrderItemProgress(customerId: number): Promise<CustomerOrderItemProgress[]> {
  if (usingPostgres) {
    const rows = await sql`
      select oi.id, oi.status, s.status as shipment_status
      from order_items oi
      join orders o on o.id = oi.order_id
      left join shipments s on s.order_item_id = oi.id
      where o.customer_id = ${customerId}
    `;
    return (rows as unknown as Array<Record<string, unknown>>).map((row) => ({
      id: num(row.id),
      status: String(row.status ?? 'pending'),
      shipment_status: (row.shipment_status as string | null) ?? null,
    }));
  }

  return store!.order_items
    .filter((item) => store!.orders.some((order) => order.id === item.order_id && order.customer_id === customerId))
    .map((item) => ({
      id: item.id,
      status: item.status,
      shipment_status: store!.shipments.find((shipment) => shipment.order_item_id === item.id)?.status ?? null,
    }));
}

export type OrderItemWithImage = OrderItem & {
  image_path: string | null;
};
export async function listCustomerOrdersWithItems(
  customerId: number
): Promise<Array<{ order: Order; items: OrderItemWithImage[] }>> {
  if (usingPostgres) {
    const rows = await sql`
      select o.*,
        coalesce(
          jsonb_agg(
            to_jsonb(oi) || jsonb_build_object('image_path', p.image_path)
            order by oi.id
          ) filter (where oi.id is not null),
          '[]'::jsonb
        ) as items
      from orders o
      left join order_items oi on oi.order_id = o.id
      left join products p on p.id = oi.product_id
      where o.customer_id = ${customerId}
      group by o.id
      order by o.created_at desc
    `;

    return (rows as unknown as Record<string, unknown>[]).map((r) => ({
      order: mapOrder(r),
      items: ((r.items as Record<string, unknown>[]) || []).map((item) => ({
        ...mapOrderItem(item),
        image_path: (item.image_path as string) ?? null,
      })),
    }));
  }

  const orders = store!.orders
    .filter((o) => o.customer_id === customerId)
    .sort((a, b) => b.id - a.id);

  return orders.map((o) => ({
    order: { ...o },
    items: store!.order_items
      .filter((oi) => oi.order_id === o.id)
      .map((oi) => {
        const product = store!.products.find(
          (p) => p.id === oi.product_id
        );

        return {
          ...oi,
          image_path: product?.image_path ?? null,
        };
      }),
  }));
}

export interface CustomerOrderItemRow {
  id: number;
  order_id: number;
  product_id: number;
  artisan_id: number;
  product_name: string;
  artisan_name: string;
  image_path: string | null;
  purchase_type: string;
  quantity: number;
  price: number;
  selected_variant: string | null;
  status: string;          // order_items.status (artisan-side progress)
  order_status: string;    // orders.status
  payment_method: string;
  courier_name: string | null;
  tracking_number: string | null;
  review_rating: number | null;
  created_at: string;
}

/** One row per purchased item, newest first, with product photo + artisan name.
 *  Used by the customer dashboard. Single query (no N+1). */
export async function listCustomerOrderItems(customerId: number, limit = 30): Promise<CustomerOrderItemRow[]> {
  if (usingPostgres) {
    const rows = await sql`
      select oi.id, oi.order_id, oi.product_id, oi.artisan_id, oi.product_name,
             oi.purchase_type, oi.quantity, oi.price, oi.selected_variant, oi.status,
             oi.courier_name, oi.tracking_number, oi.review_rating,
             o.status as order_status, o.payment_method, o.created_at,
             a.name as artisan_name, p.image_path
      from order_items oi
      join orders o on o.id = oi.order_id
      left join artisans a on a.id = oi.artisan_id
      left join products p on p.id = oi.product_id
      where o.customer_id = ${customerId}
      order by o.created_at desc, oi.id desc
      limit ${limit}`;
    return (rows as unknown as Record<string, unknown>[]).map((r) => ({
      id: num(r.id),
      order_id: num(r.order_id),
      product_id: num(r.product_id),
      artisan_id: num(r.artisan_id),
      product_name: String(r.product_name),
      artisan_name: String(r.artisan_name ?? 'Artisan'),
      image_path: (r.image_path as string) ?? null,
      purchase_type: String(r.purchase_type ?? 'product'),
      quantity: num(r.quantity),
      price: num(r.price),
      selected_variant: (r.selected_variant as string) ?? null,
      status: String(r.status ?? 'pending'),
      order_status: String(r.order_status),
      payment_method: String(r.payment_method),
      courier_name: (r.courier_name as string) ?? null,
      tracking_number: (r.tracking_number as string) ?? null,
      review_rating: r.review_rating == null ? null : num(r.review_rating),
      created_at: tsString(r.created_at) ?? new Date().toISOString(),
    }));
  }
  const orders = store!.orders.filter((o) => o.customer_id === customerId);
  const byId = new Map(orders.map((o) => [o.id, o]));
  return store!.order_items
    .filter((oi) => byId.has(oi.order_id))
    .map((oi) => {
      const o = byId.get(oi.order_id)!;
      const a = store!.artisans.find((x) => x.id === oi.artisan_id);
      const p = store!.products.find((x) => x.id === oi.product_id);
      return {
        id: oi.id,
        order_id: oi.order_id,
        product_id: oi.product_id,
        artisan_id: oi.artisan_id,
        product_name: oi.product_name,
        artisan_name: a?.name ?? 'Artisan',
        image_path: p?.image_path ?? null,
        purchase_type: oi.purchase_type,
        quantity: oi.quantity,
        price: num(oi.price),
        selected_variant: oi.selected_variant ?? null,
        status: oi.status ?? 'pending',
        order_status: o.status,
        payment_method: o.payment_method,
        courier_name: oi.courier_name ?? null,
        tracking_number: oi.tracking_number ?? null,
        review_rating: oi.review_rating ?? null,
        created_at: o.created_at,
      };
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id)
    .slice(0, limit);
}

export interface CustomerBooking {
  order_item_id: number;
  order_id: number;
  product_id: number;
  artisan_id: number;
  artisan_name: string;
  artisan_phone: string | null;
  product_name: string;
  purchase_type: string;
  quantity: number;
  price: number;
  selected_variant: string | null;
  selected_session: {
    date: string;
    time_start: string;
    time_end: string;
    location?: string;
  } | null;
  attendee_name: string | null;
  attendee_for?: 'self' | 'others' | string | null;
  attendee_contact: string | null;
  ticket_code: string | null;
  status: string;
  order_status: string;
  payment_method: string;
  created_at: string;
  venue_location: string | null;
  venue_lat: number | null;
  venue_lng: number | null;
  image_path: string | null;
}

export async function listCustomerBookings(customerId: number): Promise<CustomerBooking[]> {
  if (usingPostgres) {
    const rows = await sql`
      select oi.id as order_item_id, oi.order_id, oi.product_id, oi.artisan_id, oi.product_name,
             oi.purchase_type, oi.quantity, oi.price, oi.selected_variant, oi.selected_session,
             oi.attendee_for, oi.attendee_name, oi.attendee_contact, oi.ticket_code, oi.status,
             o.status as order_status, o.payment_method, o.created_at,
             a.name as artisan_name, a.phone as artisan_phone,
             p.tutorial_location, p.tutorial_lat, p.tutorial_lng, p.image_path
      from order_items oi
      join orders o on o.id = oi.order_id
      left join artisans a on a.id = oi.artisan_id
      left join products p on p.id = oi.product_id
      where o.customer_id = ${customerId}
        and (oi.purchase_type = 'workshop' or oi.purchase_type = 'bundle' or oi.ticket_code is not null or p.has_tutorial = true)
      order by oi.id desc`;
    return (rows as unknown as Record<string, unknown>[]).map((r) => ({
      order_item_id: num(r.order_item_id),
      order_id: num(r.order_id),
      product_id: num(r.product_id),
      artisan_id: num(r.artisan_id),
      artisan_name: String(r.artisan_name ?? 'Artisan'),
      artisan_phone: (r.artisan_phone as string) ?? null,
      product_name: String(r.product_name),
      purchase_type: (r.purchase_type as string) ?? 'workshop',
      quantity: num(r.quantity),
      price: num(r.price),
      selected_variant: (r.selected_variant as string) ?? null,
      selected_session: parseJsonish<CustomerBooking['selected_session']>(r.selected_session),
      attendee_for: (r.attendee_for as string) ?? 'self',
      attendee_name: (r.attendee_name as string) ?? null,
      attendee_contact: (r.attendee_contact as string) ?? null,
      ticket_code: (r.ticket_code as string) ?? null,
      status: String(r.status ?? 'pending'),
      order_status: String(r.order_status),
      payment_method: String(r.payment_method),
      created_at: tsString(r.created_at) ?? new Date().toISOString(),
      venue_location: (r.tutorial_location as string) ?? null,
      venue_lat: r.tutorial_lat == null ? null : num(r.tutorial_lat),
      venue_lng: r.tutorial_lng == null ? null : num(r.tutorial_lng),
      image_path: (r.image_path as string) ?? null,
    }));
  }
  const custOrders = new Set(store!.orders.filter((o) => o.customer_id === customerId).map((o) => o.id));
  return store!.order_items
    .filter((oi) => custOrders.has(oi.order_id) && (oi.purchase_type === 'workshop' || oi.purchase_type === 'bundle' || oi.ticket_code))
    .map((oi) => {
      const o = store!.orders.find((oo) => oo.id === oi.order_id);
      const a = store!.artisans.find((aa) => aa.id === oi.artisan_id);
      const p = store!.products.find((pp) => pp.id === oi.product_id);
      return {
        order_item_id: oi.id,
        order_id: oi.order_id,
        product_id: oi.product_id,
        artisan_id: oi.artisan_id,
        artisan_name: a?.name ?? 'Artisan',
        artisan_phone: a?.phone ?? null,
        product_name: oi.product_name,
        purchase_type: oi.purchase_type,
        quantity: oi.quantity,
        price: num(oi.price),
        selected_variant: oi.selected_variant ?? null,
        selected_session: oi.selected_session as CustomerBooking['selected_session'],
        attendee_for: oi.attendee_for ?? 'self',
        attendee_name: oi.attendee_name ?? null,
        attendee_contact: (oi as unknown as { attendee_contact?: string }).attendee_contact ?? null,
        ticket_code: oi.ticket_code ?? null,
        status: oi.status ?? 'pending',
        order_status: o?.status ?? 'pending',
        payment_method: o?.payment_method ?? 'cod',
        created_at: o?.created_at ?? new Date().toISOString(),
        venue_location: p?.tutorial_location ?? null,
        venue_lat: p?.tutorial_lat ?? null,
        venue_lng: p?.tutorial_lng ?? null,
        image_path: p?.image_path ?? null,
      };
    })
    .sort((a, b) => b.order_item_id - a.order_item_id);
}

export async function listArtisanOrders(artisanId: number): Promise<Array<OrderItem & { order: Order | null; customer_name: string | null }>> {
  if (usingPostgres) {
    const rows = await sql`
      select oi.*, to_jsonb(o) as order, u.name as customer_name from order_items oi
      join orders o on o.id = oi.order_id
      join users u on u.id = o.customer_id
      where oi.artisan_id = ${artisanId} order by oi.id desc`;
    return (rows as unknown as Record<string, unknown>[]).map((r) => ({
      ...mapOrderItem(r),
      order: r.order ? mapOrder(r.order as Record<string, unknown>) : null,
      customer_name: (r.customer_name as string) ?? null,
    }));
  }
  return store!.order_items
    .filter((x) => x.artisan_id === artisanId)
    .map((x) => {
      const o = store!.orders.find((oo) => oo.id === x.order_id) ?? null;
      const u = o ? store!.users.find((uu) => uu.id === o.customer_id) : undefined;
      return { ...x, order: o, customer_name: u?.name ?? null };
    })
    .sort((a, b) => b.id - a.id);
}

export async function getArtisanEarningsSummary(artisanId: number): Promise<{
  customerPayments: number;
  artisanEarnings: number;
  platformCommission: number;
  transactionCount: number;
}> {
  if (usingPostgres) {
    const rows = await sql`
      select
        coalesce(sum(gross_amount), 0) as customer_payments,
        coalesce(sum(artisan_amount), 0) as artisan_earnings,
        coalesce(sum(platform_commission), 0) as platform_commission,
        count(distinct virtual_transaction_id) as transaction_count
      from public.artisan_earnings
      where artisan_id = ${artisanId}`;
    const row = rows[0] as Record<string, unknown>;
    return {
      customerPayments: num(row.customer_payments),
      artisanEarnings: num(row.artisan_earnings),
      platformCommission: num(row.platform_commission),
      transactionCount: num(row.transaction_count),
    };
  }
  const paidOrderIds = new Set(store!.orders.filter((order) => order.status === 'paid').map((order) => order.id));
  const items = store!.order_items.filter((item) => item.artisan_id === artisanId && paidOrderIds.has(item.order_id));
  const configuredRate = Number(store!.settings.commission_rate ?? 5);
  const commissionRate = Number.isFinite(configuredRate) && configuredRate >= 0 && configuredRate <= 100 ? configuredRate : 5;
  const customerPayments = items.reduce((sum, item) => sum + num(item.price) * item.quantity, 0);
  const artisanEarnings = items.reduce((sum, item) => {
    const gross = num(item.price) * item.quantity;
    return sum + Math.round(gross * (100 - commissionRate) + Number.EPSILON) / 100;
  }, 0);
  return {
    customerPayments: Number(customerPayments.toFixed(2)),
    artisanEarnings: Number(artisanEarnings.toFixed(2)),
    platformCommission: Number((customerPayments - artisanEarnings).toFixed(2)),
    transactionCount: new Set(items.map((item) => item.order_id)).size,
  };
}

export interface AdminPaymentManagementData {
  payments: Array<{
    transactionId: number | null;
    orderId: number;
    customerName: string | null;
    paymentMethod: string;
    status: string;
    reference: string | null;
    paymentAmount: number;
    isSimulated: boolean | null;
    commissionRate: number | null;
    artisanEarnings: number | null;
    platformCommission: number | null;
    createdAt: string;
  }>;
  earnings: Array<{
    id: number;
    transactionId: number;
    orderId: number;
    artisanName: string;
    productName: string;
    grossAmount: number;
    artisanAmount: number;
    platformCommission: number;
    commissionRate: number;
    createdAt: string;
  }>;
}

export async function getAdminPaymentManagementData(): Promise<AdminPaymentManagementData> {
  if (usingPostgres) {
    const [paymentRows, earningRows] = await Promise.all([
      sql`
        select
          vt.id as transaction_id,
          o.id as order_id,
          u.name as customer_name,
          o.payment_method,
          o.status,
          coalesce(vt.payment_reference, o.payment_reference) as reference,
          o.total_amount as payment_amount,
          vt.is_simulated,
          vt.commission_rate,
          vt.artisan_earnings,
          vt.platform_commission,
          coalesce(vt.created_at, o.created_at) as created_at
        from public.orders o
        left join public.virtual_transactions vt on vt.order_id = o.id
        left join public.users u on u.id = o.customer_id
        order by o.created_at desc
        limit 200`,
      sql`
        select
          ae.id,
          ae.virtual_transaction_id as transaction_id,
          vt.order_id,
          a.name as artisan_name,
          ae.product_name,
          ae.gross_amount,
          ae.artisan_amount,
          ae.platform_commission,
          ae.commission_rate,
          ae.created_at
        from public.artisan_earnings ae
        join public.virtual_transactions vt on vt.id = ae.virtual_transaction_id
        left join public.artisans a on a.id = ae.artisan_id
        order by ae.created_at desc
        limit 200`,
    ]);

    return {
      payments: (paymentRows as unknown as Record<string, unknown>[]).map((row) => ({
        transactionId: row.transaction_id == null ? null : num(row.transaction_id),
        orderId: num(row.order_id),
        customerName: (row.customer_name as string) ?? null,
        paymentMethod: String(row.payment_method),
        status: String(row.status),
        reference: (row.reference as string) ?? null,
        paymentAmount: num(row.payment_amount),
        isSimulated: row.is_simulated == null ? null : Boolean(row.is_simulated),
        commissionRate: row.commission_rate == null ? null : num(row.commission_rate),
        artisanEarnings: row.artisan_earnings == null ? null : num(row.artisan_earnings),
        platformCommission: row.platform_commission == null ? null : num(row.platform_commission),
        createdAt: tsString(row.created_at) ?? new Date().toISOString(),
      })),
      earnings: (earningRows as unknown as Record<string, unknown>[]).map((row) => ({
        id: num(row.id),
        transactionId: num(row.transaction_id),
        orderId: num(row.order_id),
        artisanName: (row.artisan_name as string) ?? 'Unknown artisan',
        productName: String(row.product_name),
        grossAmount: num(row.gross_amount),
        artisanAmount: num(row.artisan_amount),
        platformCommission: num(row.platform_commission),
        commissionRate: num(row.commission_rate),
        createdAt: tsString(row.created_at) ?? new Date().toISOString(),
      })),
    };
  }

  const configuredRate = Number(store!.settings.commission_rate ?? 5);
  const commissionRate = Number.isFinite(configuredRate) && configuredRate >= 0 && configuredRate <= 100
    ? configuredRate
    : 5;
  const roundMoney = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
  const orders = [...store!.orders]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 200);
  const earnings: AdminPaymentManagementData['earnings'] = [];
  const payments = orders.map((order) => {
    const orderItems = store!.order_items.filter((item) => item.order_id === order.id);
    let artisanEarnings = 0;
    let platformCommission = 0;

    if (order.status === 'paid') {
      for (const item of orderItems) {
        const grossAmount = item.price * item.quantity;
        const artisanAmount = roundMoney(grossAmount * (100 - commissionRate) / 100);
        const itemCommission = roundMoney(grossAmount - artisanAmount);
        artisanEarnings += artisanAmount;
        platformCommission += itemCommission;
        earnings.push({
          id: item.id,
          transactionId: order.id,
          orderId: order.id,
          artisanName: store!.artisans.find((artisan) => artisan.id === item.artisan_id)?.name ?? 'Unknown artisan',
          productName: item.product_name,
          grossAmount,
          artisanAmount,
          platformCommission: itemCommission,
          commissionRate,
          createdAt: order.created_at,
        });
      }
    }

    const customer = store!.users.find((user) => user.id === order.customer_id);
    const hasTransaction = order.status === 'paid';
    return {
      transactionId: hasTransaction ? order.id : null,
      orderId: order.id,
      customerName: customer?.name ?? null,
      paymentMethod: order.payment_method,
      status: order.status,
      reference: order.payment_reference,
      paymentAmount: order.total_amount,
      isSimulated: hasTransaction ? true : null,
      commissionRate: hasTransaction ? commissionRate : null,
      artisanEarnings: hasTransaction ? roundMoney(artisanEarnings) : null,
      platformCommission: hasTransaction ? roundMoney(platformCommission) : null,
      createdAt: order.created_at,
    };
  });

  return {
    payments,
    earnings: earnings.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 200),
  };
}

export async function listProductReviews(productId: number): Promise<ProductReview[]> {
  if (usingPostgres) {
    const rows = await sql`
      select oi.id, oi.purchase_type, oi.review_rating, oi.review_comment, oi.reviewed_at,
             u.name as customer_name
      from order_items oi
      join orders o on o.id = oi.order_id
      join users u on u.id = o.customer_id
      where oi.product_id = ${productId} and oi.review_rating is not null
      order by oi.reviewed_at desc`;
    return (rows as unknown as Record<string, unknown>[]).map((r) => ({
      id: Number(r.id),
      purchase_type: r.purchase_type as ProductReview['purchase_type'],
      review_rating: Number(r.review_rating),
      review_comment: (r.review_comment as string) ?? null,
      reviewed_at: r.reviewed_at ? new Date(r.reviewed_at as string).toISOString() : null,
      customer_name: (r.customer_name as string) ?? null,
    }));
  }
  return store!.order_items
    .filter((x) => x.product_id === productId && x.review_rating != null)
    .map((x) => {
      const o = store!.orders.find((oo) => oo.id === x.order_id);
      const u = o ? store!.users.find((uu) => uu.id === o.customer_id) : undefined;
      return {
        id: x.id,
        purchase_type: x.purchase_type,
        review_rating: x.review_rating as number,
        review_comment: x.review_comment,
        reviewed_at: x.reviewed_at,
        customer_name: u?.name ?? null,
      };
    })
    .sort((a, b) => (b.reviewed_at ?? '').localeCompare(a.reviewed_at ?? ''));
}

export async function updateOrderStatus(orderId: number, status: string): Promise<void> {
  if (usingPostgres) {
    await sql`update orders set status = ${status} where id = ${orderId}`;
    return;
  }
  const o = store!.orders.find((x) => x.id === orderId);
  if (o) o.status = status;
}

export async function restoreItemStock(item: OrderItem): Promise<void> {
  if (item.purchase_type === 'workshop') return;
  if (usingPostgres) {
    await sql`update products set stock_quantity = stock_quantity + ${item.quantity} where id = ${item.product_id}`;
    if (item.selected_variant) {
      const vrows = await sql`select variations_data from products where id = ${item.product_id}`;
      let variants: Array<{ name: string; stock: number; price: number; type: string; typeLabel: string }> | null = null;
      try {
        variants = typeof vrows[0].variations_data === 'string' ? JSON.parse(vrows[0].variations_data) : (vrows[0].variations_data as typeof variants);
      } catch { /* ignore */ }
      const entry = variants?.find((v) => `${v.typeLabel}: ${v.name}` === item.selected_variant);
      if (entry) {
        const updated = variants!.map((v) => (v === entry ? { ...v, stock: v.stock + item.quantity } : v));
        await sql`update products set variations_data = ${JSON.stringify(updated)}::jsonb where id = ${item.product_id}`;
      }
    }
    return;
  }
  const p = store!.products.find((x) => x.id === item.product_id);
  if (p) {
    p.stock_quantity += item.quantity;
    if (item.selected_variant && Array.isArray(p.variations_data)) {
      const entry = p.variations_data.find((v) => `${v.typeLabel}: ${v.name}` === item.selected_variant);
      if (entry) entry.stock += item.quantity;
    }
  }
}

export async function cancelOrderCustomer(
  orderId: number,
  customerId: number,
  reason?: string
): Promise<{ success: boolean; message: string }> {
  invalidate('admin:stats');
  if (usingPostgres) {
    const oRows = await sql`select * from orders where id = ${orderId} limit 1`;
    if (!oRows.length) return { success: false, message: 'Order not found.' };
    const order = mapOrder(oRows[0] as unknown as Record<string, unknown>);
    if (order.customer_id !== customerId) return { success: false, message: 'Unauthorized.' };
    if (order.status === 'cancelled') {
      return { success: false, message: 'Order is already cancelled.' };
    }
    const items = await getOrderItems(orderId);
    const hasProgressed = items.some((i) => ['shipped', 'delivered', 'received', 'attended'].includes(i.status));
    if (hasProgressed) {
      return {
        success: false,
        message: 'Order cannot be cancelled because it has already progressed to shipping or workshop attendance.',
      };
    }
    if (!['pending', 'awaiting_payment', 'paid'].includes(order.status)) {
      return {
        success: false,
        message: `Order cannot be cancelled because it is already ${order.status.replace(/_/g, ' ')}.`,
      };
    }

    await sql`update orders set status = 'cancelled' where id = ${orderId}`;
    await sql`update order_items set status = 'cancelled' where order_id = ${orderId}`;

    for (const it of items) {
      await restoreItemStock(it);

      await pushNotification({
        userId: it.artisan_id,
        role: 'artisan',
        type: 'order_status',
        message: `⚠️ Customer cancelled order #${orderId} (${it.product_name} × ${it.quantity})${reason ? `: "${reason}"` : '.'}${order.status === 'paid' ? ' (Order was paid — refund processing required)' : ''}`,
      });
    }

    return { success: true, message: 'Order has been successfully cancelled.' };
  }

  const o = store!.orders.find((x) => x.id === orderId);
  if (!o) return { success: false, message: 'Order not found.' };
  if (o.customer_id !== customerId) return { success: false, message: 'Unauthorized.' };
  if (o.status === 'cancelled') {
    return { success: false, message: 'Order is already cancelled.' };
  }
  const its = store!.order_items.filter((x) => x.order_id === orderId);
  const hasProgressed = its.some((i) => ['shipped', 'delivered', 'received', 'attended'].includes(i.status));
  if (hasProgressed) {
    return {
      success: false,
      message: 'Order cannot be cancelled because it has already progressed to shipping or workshop attendance.',
    };
  }
  if (!['pending', 'awaiting_payment', 'paid'].includes(o.status)) {
    return { success: false, message: `Order cannot be cancelled because it is already ${o.status}.` };
  }

  o.status = 'cancelled';
  for (const it of its) {
    if (it.status !== 'cancelled') {
      it.status = 'cancelled';
      recordDemoOrderItemStatus(it.id, 'cancelled');
    }
    await restoreItemStock(it);
  }

  return { success: true, message: 'Order has been successfully cancelled.' };
}

export async function getOrderItem(itemId: number): Promise<OrderItem | null> {
  if (usingPostgres) {
    const rows = await sql`select * from order_items where id = ${itemId} limit 1`;
    return rows.length ? mapOrderItem(rows[0] as unknown as Record<string, unknown>) : null;
  }
  return store!.order_items.find((x) => x.id === itemId) ?? null;
}

export async function updateOrderItemStatus(itemId: number, status: string): Promise<void> {
  const item = await getOrderItem(itemId);
  if (item && status === 'cancelled' && item.status !== 'cancelled') {
    await restoreItemStock(item);
  }

  if (usingPostgres) {
    await sql`update order_items set status = ${status} where id = ${itemId}`;
    return;
  }
  const i = store!.order_items.find((x) => x.id === itemId);
  if (i && i.status !== status) {
    i.status = status;
    recordDemoOrderItemStatus(i.id, status);
  }
}

export interface OrderItemStatusEvent {
  status: string;
  at: string;
}

export async function listOrderItemStatusHistory(
  orderItemIds: number[],
): Promise<Map<number, OrderItemStatusEvent[]>> {
  const historyByItem = new Map<number, OrderItemStatusEvent[]>();
  if (!orderItemIds.length) return historyByItem;

  if (usingPostgres) {
    const rows = await sql`
      select order_item_id, status, changed_at
      from order_item_status_history
      where order_item_id = any(${orderItemIds})
      order by changed_at, id
    `;
    for (const row of rows as unknown as Array<Record<string, unknown>>) {
      const itemId = num(row.order_item_id);
      const events = historyByItem.get(itemId) ?? [];
      events.push({
        status: String(row.status),
        at: tsString(row.changed_at) ?? new Date().toISOString(),
      });
      historyByItem.set(itemId, events);
    }
    return historyByItem;
  }

  const requestedIds = new Set(orderItemIds);
  for (const event of store!.order_item_status_history
    .filter((entry) => requestedIds.has(entry.order_item_id))
    .sort((a, b) => a.changed_at.localeCompare(b.changed_at))) {
    const events = historyByItem.get(event.order_item_id) ?? [];
    events.push({ status: event.status, at: event.changed_at });
    historyByItem.set(event.order_item_id, events);
  }
  return historyByItem;
}

export async function updateOrderItemReview(itemId: number, rating: number, comment: string | null): Promise<void> {
  if (usingPostgres) {
    await sql`update order_items set review_rating = ${rating}, review_comment = ${comment}, reviewed_at = now() where id = ${itemId}`;
  } else {
    const i = store!.order_items.find((x) => x.id === itemId);
    if (i) { i.review_rating = rating; i.review_comment = comment; i.reviewed_at = new Date().toISOString(); }
  }
  invalidate('product-rating-stats*');
}

export async function setOrderPayment(orderId: number, opts: { receipt?: string; reference?: string; status?: string }): Promise<void> {
  invalidate('admin:stats');
  if (usingPostgres) {
    await sql`update orders set
        payment_receipt = coalesce(${opts.receipt ?? null}, payment_receipt),
        payment_reference = coalesce(${opts.reference ?? null}, payment_reference),
        status = coalesce(${opts.status ?? null}, status)
      where id = ${orderId}`;
    if (opts.status === 'paid') {
      await sql`update order_items set status = 'pending' where order_id = ${orderId} and status = 'awaiting_payment'`;
    }
    return;
  }
  const o = store!.orders.find((x) => x.id === orderId);
  if (!o) return;
  if (opts.receipt) o.payment_receipt = opts.receipt;
  if (opts.reference) o.payment_reference = opts.reference;
  if (opts.status) {
    o.status = opts.status;
    if (opts.status === 'paid') {
      for (const it of store!.order_items.filter((x) => x.order_id === orderId && x.status === 'awaiting_payment')) {
        it.status = 'pending';
        recordDemoOrderItemStatus(it.id, 'pending');
      }
    }
  }
}

export async function listPendingPaymentOrders(): Promise<Order[]> {
  if (usingPostgres) {
    const rows = await sql`select * from orders where payment_method = 'gcash' and status = 'awaiting_payment' order by created_at desc`;
    return (rows as unknown as Record<string, unknown>[]).map(mapOrder);
  }
  return store!.orders.filter((o) => o.payment_method === 'gcash' && o.status === 'awaiting_payment');
}

export async function listAllOrders(): Promise<Order[]> {
  if (usingPostgres) {
    const rows = await sql`select * from orders order by created_at desc limit 200`;
    return (rows as unknown as Record<string, unknown>[]).map(mapOrder);
  }
  return [...store!.orders].sort((a, b) => b.id - a.id);
}


export async function listAllOrdersWithItems(): Promise<
  Array<{ order: Order; items: OrderItem[]; customer_name: string | null }>
> {
  if (usingPostgres) {
    const rows = await sql`
      select
        o.*,
        u.name as customer_name,
        coalesce(oi.items, '[]'::jsonb) as items
      from orders o
      left join users u on u.id = o.customer_id
      left join lateral (
        select jsonb_agg(to_jsonb(oi.*) order by oi.id) as items
        from order_items oi
        inner join products p on p.id = oi.product_id
        inner join artisans a on a.id = oi.artisan_id
        where oi.order_id = o.id
          and p.name <> 'Deleted artisan product'
          and a.account_deleted_at is null
      ) oi on true
      where oi.items is not null
      order by o.created_at desc
      limit 200
    `;

    return (rows as unknown as Record<string, unknown>[]).map((r) => ({
      order: mapOrder(r),
      customer_name: (r.customer_name as string) ?? null,
      items: ((r.items as unknown as Record<string, unknown>[]) || [])
        .map(mapOrderItem),
    }));
  }

  const orders = [...store!.orders].sort((a, b) => b.id - a.id);

  return orders
    .map((o) => {
      const customer = store!.users.find((u) => u.id === o.customer_id);

      const items = store!.order_items
        .filter((oi) => {
          if (oi.order_id !== o.id) return false;

          const product = store!.products.find(
            (p) => p.id === oi.product_id
          );

          const artisan = store!.artisans.find(
            (a) => a.id === oi.artisan_id
          );

          return (
            product &&
            product.name !== 'Deleted artisan product' &&
            artisan &&
            !artisan.account_deleted_at
          );
        })
        .map((oi) => ({ ...oi }));

      return {
        order: { ...o },
        customer_name: customer?.name ?? null,
        items,
      };
    })
    .filter((row) => row.items.length > 0);
}


// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------
export async function pushNotification(n: { userId: number; role: string; type: string; message: string; data?: object }): Promise<void> {
  if (usingPostgres) {
    if (n.role === 'artisan') {
      await sql`insert into notifications (artisan_id, user_role, type, message, data)
        values (${n.userId}, ${n.role}, ${n.type}, ${n.message}, ${(n.data ?? null) as unknown as string | null})`;
    } else {
      await sql`insert into notifications (user_id, user_role, type, message, data)
        values (${n.userId}, ${n.role}, ${n.type}, ${n.message}, ${(n.data ?? null) as unknown as string | null})`;
    }
    return;
  }
  store!.notifications.push({
    id: Math.max(0, ...store!.notifications.map((x) => x.id)) + 1,
    user_id: n.role === 'artisan' ? null : n.userId,
    artisan_id: n.role === 'artisan' ? n.userId : null,
    user_role: n.role, type: n.type, message: n.message,
    is_read: false, created_at: new Date().toISOString(),
  });
}

export async function listNotifications(userId: number, role: string): Promise<Notification[]> {
  if (usingPostgres) {
    const rows = role === 'artisan'
      ? await sql`select * from notifications where artisan_id = ${userId} and user_role = ${role} order by created_at desc limit 50`
      : await sql`select * from notifications where user_id = ${userId} and user_role = ${role} order by created_at desc limit 50`;
    return (rows as unknown as Record<string, unknown>[]).map((r) => ({
      id: num(r.id), user_id: r.user_id == null ? null : num(r.user_id),
      artisan_id: r.artisan_id == null ? null : num(r.artisan_id),
      user_role: String(r.user_role), type: String(r.type),
      message: String(r.message), is_read: Boolean(r.is_read), created_at: tsString(r.created_at) ?? new Date().toISOString(),
    }));
  }
  return store!.notifications.filter((n) =>
    n.user_role === role && (role === 'artisan' ? n.artisan_id === userId : n.user_id === userId)
  ).sort((a, b) => b.id - a.id);
}

export async function markNotificationsRead(userId: number, role: string): Promise<void> {
  if (usingPostgres) {
    if (role === 'artisan') {
      await sql`update notifications set is_read = true where artisan_id = ${userId} and user_role = ${role}`;
    } else {
      await sql`update notifications set is_read = true where user_id = ${userId} and user_role = ${role}`;
    }
    return;
  }
  store!.notifications.forEach((n) => {
    if (n.user_role === role && (role === 'artisan' ? n.artisan_id === userId : n.user_id === userId)) n.is_read = true;
  });
}

export async function getUnreadNotificationCount(userId: number, role: string): Promise<number> {
  if (usingPostgres) {
    const rows = role === 'artisan'
      ? await sql`select count(*)::int as n from notifications where artisan_id = ${userId} and user_role = ${role} and is_read = false`
      : await sql`select count(*)::int as n from notifications where user_id = ${userId} and user_role = ${role} and is_read = false`;
    return num((rows[0] as Record<string, unknown>)?.n ?? 0);
  }
  return store!.notifications.filter((n) =>
    n.user_role === role &&
    (role === 'artisan' ? n.artisan_id === userId : n.user_id === userId) &&
    !n.is_read
  ).length;
}

// ---------------------------------------------------------------------------
// Chat
// ---------------------------------------------------------------------------
export async function openConversation(customerId: number, artisanId: number, productId: number): Promise<number> {
  if (usingPostgres) {
    const rows = await sql`select id from chat_conversations where customer_id = ${customerId} and artisan_id = ${artisanId} limit 1`;
    if (rows.length) {
      const id = num((rows[0] as Record<string, unknown>).id);
      await sql`update chat_conversations set product_id = ${productId}, last_message_at = now() where id = ${id}`;
      return id;
    }
    const ins = await sql`insert into chat_conversations (customer_id, artisan_id, product_id) values (${customerId}, ${artisanId}, ${productId}) returning id`;
    return num((ins[0] as Record<string, unknown>).id);
  }
  let conv = store!.chat_conversations.find((c) => c.customer_id === customerId && c.artisan_id === artisanId);
  if (!conv) {
    conv = {
      id: Math.max(0, ...store!.chat_conversations.map((c) => c.id)) + 1,
      customer_id: customerId, artisan_id: artisanId, product_id: productId,
      last_message_at: new Date().toISOString(), created_at: new Date().toISOString(),
    };
    store!.chat_conversations.push(conv);
  } else {
    conv.product_id = productId;
    conv.last_message_at = new Date().toISOString();
  }
  return conv.id;
}

export async function getConversation(id: number): Promise<{ id: number; customer_id: number; artisan_id: number; product_id: number | null } | null> {
  if (usingPostgres) {
    const rows = await sql`select id, customer_id, artisan_id, product_id from chat_conversations where id = ${id} limit 1`;
    if (!rows.length) return null;
    // bigint columns arrive as STRINGS from postgres.js — they must be mapped
    // through num() or every `=== session.id` participant check fails (chat
    // 403s for both sides even though the conversation exists).
    const r = rows[0] as Record<string, unknown>;
    return {
      id: num(r.id),
      customer_id: num(r.customer_id),
      artisan_id: num(r.artisan_id),
      product_id: r.product_id == null ? null : num(r.product_id),
    };
  }
  const c = store!.chat_conversations.find((x) => x.id === id);
  return c ? { id: c.id, customer_id: c.customer_id, artisan_id: c.artisan_id, product_id: c.product_id } : null;
}

export async function listConversations(user: { id: number; role: Role }): Promise<Array<{ id: number; counterpart: string; product_id: number | null; product_name: string | null; last_message_at: string }>> {
  if (usingPostgres) {
    const isCustomer = user.role === 'customer';
    // Left join + coalesce: a missing users row must never silently drop a
    // conversation from the inbox.
    const rows = await sql`
      select c.id, c.product_id,
        ${isCustomer ? sql`a.name` : sql`coalesce(u.name, 'Customer')`} as counterpart,
        p.name as product_name, c.last_message_at
      from chat_conversations c
      join artisans a on a.id = c.artisan_id
      left join users u on u.id = c.customer_id
      left join products p on p.id = c.product_id
      where ${isCustomer ? sql`c.customer_id = ${user.id}` : sql`c.artisan_id = ${user.id}`}
      order by c.last_message_at desc`;
    return (rows as unknown as Record<string, unknown>[]).map((r) => ({
      id: num(r.id), counterpart: String(r.counterpart), product_name: (r.product_name as string) ?? null,
      product_id: r.product_id == null ? null : num(r.product_id),
      last_message_at: String(r.last_message_at),
    }));
  }
  const mine = store!.chat_conversations.filter((c) => (user.role === 'customer' ? c.customer_id === user.id : c.artisan_id === user.id));
  return mine
    .map((c) => {
      const artisan = store!.artisans.find((a) => a.id === c.artisan_id);
      const cust = store!.users.find((u) => u.id === c.customer_id);
      const product = c.product_id ? store!.products.find((p) => p.id === c.product_id) : null;
      return {
        id: c.id,
        counterpart: user.role === 'customer' ? artisan?.name ?? 'Artisan' : cust?.name ?? 'Customer',
        product_id: c.product_id ?? null,
        product_name: product?.name ?? null,
        last_message_at: c.last_message_at,
      };
    })
    .sort((a, b) => b.last_message_at.localeCompare(a.last_message_at));
}

export async function listMessages(conversationId: number): Promise<ChatMessage[]> {
  if (usingPostgres) {
    const rows = await sql`
      select m.*, p.name as product_name,
        replied.message as reply_to_message,
        replied.sender_role as reply_to_sender_role
      from chat_messages m
      left join products p on p.id = m.product_id
      left join chat_messages replied on replied.id = m.reply_to_message_id
      where m.conversation_id = ${conversationId}
      order by m.created_at asc
      limit 200`;
    return (rows as unknown as Record<string, unknown>[]).map((r) => ({
      id: num(r.id), conversation_id: num(r.conversation_id), sender_role: r.sender_role as ChatMessage['sender_role'],
      message: String(r.message),
      product_id: r.product_id == null ? null : num(r.product_id),
      product_name: r.product_name == null ? null : String(r.product_name),
      reply_to_message_id: r.reply_to_message_id == null ? null : num(r.reply_to_message_id),
      reply_to_message: r.reply_to_message == null ? null : String(r.reply_to_message),
      reply_to_sender_role: r.reply_to_sender_role == null ? null : r.reply_to_sender_role as ChatMessage['reply_to_sender_role'],
      read_at: tsString(r.read_at), created_at: tsString(r.created_at) ?? new Date().toISOString(),
    }));
  }
  return store!.chat_messages
    .filter((m) => m.conversation_id === conversationId)
    .map((m) => ({
      ...m,
      product_name: m.product_id ? store!.products.find((p) => p.id === m.product_id)?.name ?? null : null,
      reply_to_message: m.reply_to_message_id
        ? store!.chat_messages.find((reply) => reply.id === m.reply_to_message_id)?.message ?? null
        : null,
      reply_to_sender_role: m.reply_to_message_id
        ? store!.chat_messages.find((reply) => reply.id === m.reply_to_message_id)?.sender_role ?? null
        : null,
    }))
    .sort((a, b) => a.id - b.id);
}

export async function getMessageReplyTarget(
  conversationId: number,
  messageId: number,
): Promise<{ id: number; sender_role: ChatMessage['sender_role']; message: string } | null> {
  if (usingPostgres) {
    const rows = await sql`
      select id, sender_role, message
      from chat_messages
      where id = ${messageId} and conversation_id = ${conversationId}
      limit 1`;
    if (!rows.length) return null;
    const row = rows[0] as Record<string, unknown>;
    return {
      id: num(row.id),
      sender_role: row.sender_role as ChatMessage['sender_role'],
      message: String(row.message),
    };
  }
  const message = store!.chat_messages.find((item) =>
    item.id === messageId && item.conversation_id === conversationId
  );
  return message
    ? { id: message.id, sender_role: message.sender_role, message: message.message }
    : null;
}

/** Unread incoming chat messages for a customer (sent by artisans, read_at still null). */
export async function getUnreadMessageCount(customerId: number): Promise<number> {
  if (usingPostgres) {
    const rows = await sql`
      select count(*)::int as n
      from chat_messages m
      join chat_conversations c on c.id = m.conversation_id
      where c.customer_id = ${customerId} and m.sender_role = 'artisan' and m.read_at is null`;
    return num((rows[0] as Record<string, unknown>)?.n ?? 0);
  }
  const mine = new Set(store!.chat_conversations.filter((c) => c.customer_id === customerId).map((c) => c.id));
  return store!.chat_messages.filter((m) => mine.has(m.conversation_id) && m.sender_role === 'artisan' && !m.read_at).length;
}

export async function getUnreadArtisanMessageCount(artisanId: number): Promise<number> {
  if (usingPostgres) {
    const rows = await sql`
      select count(*)::int as n
      from chat_messages m
      join chat_conversations c on c.id = m.conversation_id
      where c.artisan_id = ${artisanId} and m.sender_role = 'customer' and m.read_at is null`;
    return num((rows[0] as Record<string, unknown>)?.n ?? 0);
  }
  const mine = new Set(store!.chat_conversations.filter((c) => c.artisan_id === artisanId).map((c) => c.id));
  return store!.chat_messages.filter((m) => mine.has(m.conversation_id) && m.sender_role === 'customer' && !m.read_at).length;
}

export async function markArtisanMessagesRead(artisanId: number): Promise<void> {
  if (usingPostgres) {
    await sql`
      update chat_messages m set read_at = now()
      from chat_conversations c
      where c.id = m.conversation_id and c.artisan_id = ${artisanId}
        and m.sender_role = 'customer' and m.read_at is null`;
    return;
  }
  const mine = new Set(store!.chat_conversations.filter((c) => c.artisan_id === artisanId).map((c) => c.id));
  store!.chat_messages.forEach((m) => {
    if (mine.has(m.conversation_id) && m.sender_role === 'customer' && !m.read_at) {
      m.read_at = new Date().toISOString();
    }
  });
}

export async function sendMessage(
  conversationId: number,
  senderRole: 'customer' | 'artisan',
  message: string,
  requestedProductId?: number | null,
  replyToMessageId?: number | null,
): Promise<void> {
  const conversation = await getConversation(conversationId);
  const productId = requestedProductId !== undefined
    ? requestedProductId
    : (conversation?.product_id ?? null);
  if (usingPostgres) {
    await sql`insert into chat_messages (conversation_id, sender_role, message, product_id, reply_to_message_id)
      values (${conversationId}, ${senderRole}, ${message}, ${productId}, ${replyToMessageId ?? null})`;
    await sql`update chat_conversations set last_message_at = now() where id = ${conversationId}`;
    return;
  }
  store!.chat_messages.push({
    id: Math.max(0, ...store!.chat_messages.map((m) => m.id)) + 1,
    conversation_id: conversationId, sender_role: senderRole, message,
    product_id: productId,
    product_name: productId ? store!.products.find((p) => p.id === productId)?.name ?? null : null,
    reply_to_message_id: replyToMessageId ?? null,
    reply_to_message: null,
    reply_to_sender_role: null,
    read_at: null, created_at: new Date().toISOString(),
  });
  const c = store!.chat_conversations.find((x) => x.id === conversationId);
  if (c) c.last_message_at = new Date().toISOString();
}

// ---------------------------------------------------------------------------
// Activity log
// ---------------------------------------------------------------------------
export async function logActivity(entry: { userId?: number | null; role?: string; userName?: string; action: string; description: string; ip?: string }): Promise<void> {
  if (usingPostgres) {
    await sql`insert into activity_logs (user_id, user_role, user_name, action, description, ip_address)
      values (${entry.userId ?? null}, ${entry.role ?? 'system'}, ${entry.userName ?? 'System'}, ${entry.action}, ${entry.description}, ${entry.ip ?? ''})`;
    return;
  }
  store!.activity_logs.push({
    id: Math.max(0, ...store!.activity_logs.map((x) => x.id)) + 1,
    user_id: entry.userId ?? null, user_role: entry.role ?? 'system', user_name: entry.userName ?? 'System',
    action: entry.action, description: entry.description, created_at: new Date().toISOString(),
  });
}


export interface ActivityLogDateFilter {
  from?: string;
  to?: string;
}

export async function listActivityLogs(
  limit = 100,
  filter?: ActivityLogDateFilter
): Promise<ActivityLog[]> {
  if (usingPostgres) {
    const rows = filter?.from && filter?.to
      ? await sql`
          select *
          from activity_logs
          where created_at >= ${filter.from}::timestamptz
            and created_at < ${filter.to}::timestamptz
          order by created_at desc
          limit ${limit}
        `
      : await sql`
          select *
          from activity_logs
          order by created_at desc
          limit ${limit}
        `;

    return (rows as unknown as Record<string, unknown>[]).map((r) => ({
      id: num(r.id),
      user_id: r.user_id == null ? null : num(r.user_id),
      user_role: String(r.user_role ?? 'system'),
      user_name: String(r.user_name ?? 'System'),
      action: String(r.action ?? ''),
      description: String(r.description ?? ''),
      created_at: tsString(r.created_at) ?? new Date().toISOString(),
    }));
  }

  let logs = [...store!.activity_logs];

  if (filter?.from && filter?.to) {
    const from = new Date(filter.from).getTime();
    const to = new Date(filter.to).getTime();

    logs = logs.filter((log) => {
      const timestamp = new Date(log.created_at).getTime();
      return timestamp >= from && timestamp < to;
    });
  }

  return logs
    .sort((a, b) => b.id - a.id)
    .slice(0, limit);
}


// ---------------------------------------------------------------------------
// Admin stats
// ---------------------------------------------------------------------------
export async function adminStats(): Promise<{ customers: number; artisans: number; pendingArtisans: number; orders: number; revenue: number; products: number }> {
  return cached('admin:stats', async () => {
    if (usingPostgres) {
      const r = await sql`
        select
          (select count(*) from users where role = 'customer' and account_deleted_at is null) as customers,
          (select count(*) from artisans where account_deleted_at is null) as artisans,
          (select count(*) from artisans where verification_status = 'pending' and application_submitted = true and account_deleted_at is null) as pending_artisans,
          (select count(*) from orders) as orders,
          (select coalesce(sum(total_amount), 0) from orders where status = 'paid') as revenue,
          (select count(*) from products) as products`;
      const row = r[0] as Record<string, unknown>;
      return {
        customers: num(row.customers), artisans: num(row.artisans), pendingArtisans: num(row.pending_artisans),
        orders: num(row.orders), revenue: num(row.revenue), products: num(row.products),
      };
    }
    return {
      customers: store!.users.filter((u) => u.role === 'customer' && !u.account_deleted_at).length,
      artisans: store!.artisans.filter((artisan) => !artisan.account_deleted_at).length,
      pendingArtisans: store!.artisans.filter((a) => a.verification_status === 'pending' && a.application_submitted !== false && !a.account_deleted_at).length,
      orders: store!.orders.length,
      revenue: store!.orders.filter((o) => o.status === 'paid').reduce((s, o) => s + o.total_amount, 0),
      products: store!.products.length,
    };
  }, 15_000);
}

// ---------------------------------------------------------------------------
// Products (artisan CRUD)
// ---------------------------------------------------------------------------
export async function createProduct(artisanId: number, p: Partial<Product>): Promise<number> {
  invalidate('products:active:default');
  invalidate('admin:stats');
  if (usingPostgres) {
    const rows = await sql`insert into products (artisan_id, name, description, price, stock_quantity, category, materials_used, has_tutorial, tutorial_title, tutorial_description, tutorial_price, tutorial_capacity, tutorial_location, tutorial_lat, tutorial_lng, tutorial_dates, tutorial_fee_type, has_variations, variations_data)
      values (${artisanId}, ${p.name!}, ${p.description ?? null}, ${p.price ?? 0}, ${p.stock_quantity ?? 0}, ${p.category ?? null}, ${p.materials_used ?? null},
              ${p.has_tutorial ?? false}, ${p.tutorial_title ?? null}, ${p.tutorial_description ?? null}, ${p.tutorial_price ?? null},
              ${p.tutorial_capacity ?? null}, ${p.tutorial_location ?? null}, ${p.tutorial_lat ?? null}, ${p.tutorial_lng ?? null},
              ${(p.tutorial_dates ? JSON.stringify(p.tutorial_dates) : null) as unknown as string | null}, ${p.tutorial_fee_type ?? null},
              ${p.has_variations ?? false}, ${(p.variations_data ? JSON.stringify(p.variations_data) : null) as unknown as string | null})
      returning id`;
    return num(rows[0].id);
  }
  const id = Math.max(0, ...store!.products.map((x) => x.id)) + 1;
  store!.products.push({
    id, artisan_id: artisanId, name: p.name!, description: p.description ?? null, price: p.price ?? 0,
    stock_quantity: p.stock_quantity ?? 0, category: p.category ?? null, image_path: null, product_gallery: null,
    video_path: null, status: 'active', nfc_tag_id: null, nfc_tag_status: null, has_tutorial: p.has_tutorial ?? false,
    tutorial_title: p.tutorial_title ?? null, tutorial_description: p.tutorial_description ?? null,
    tutorial_dates: (p.tutorial_dates as Product['tutorial_dates']) ?? null, tutorial_price: p.tutorial_price ?? null,
    tutorial_capacity: p.tutorial_capacity ?? null, tutorial_location: p.tutorial_location ?? null,
    tutorial_lat: p.tutorial_lat ?? null, tutorial_lng: p.tutorial_lng ?? null,
    tutorial_fee_type: p.tutorial_fee_type ?? null,
    tutorial_learnings: null, tutorial_status: null, materials_used: p.materials_used ?? null, has_variations: p.has_variations ?? false,
    variation_pricing: p.variation_pricing ?? false, variations_data: (p.variations_data as Product['variations_data']) ?? null,
    created_at: new Date().toISOString(),
  });
  return id;
}

export async function updateProduct(artisanId: number, id: number, p: Partial<Product>): Promise<void> {
  invalidate('products:active:default');
  invalidate(`product:${id}`);
  invalidate('admin:stats');
  if (usingPostgres) {
    await sql`update products set
        name = coalesce(${p.name ?? null}, name),
        description = coalesce(${p.description ?? null}, description),
        price = coalesce(${p.price ?? null}, price),
        stock_quantity = coalesce(${p.stock_quantity ?? null}, stock_quantity),
        category = coalesce(${p.category ?? null}, category),
        status = coalesce(${p.status ?? null}, status),
        has_tutorial = coalesce(${p.has_tutorial ?? null}, has_tutorial),
        tutorial_title = coalesce(${p.tutorial_title ?? null}, tutorial_title),
        tutorial_description = coalesce(${p.tutorial_description ?? null}, tutorial_description),
        tutorial_price = coalesce(${p.tutorial_price ?? null}, tutorial_price),
        tutorial_capacity = coalesce(${p.tutorial_capacity ?? null}, tutorial_capacity),
        tutorial_location = coalesce(${p.tutorial_location ?? null}, tutorial_location),
        tutorial_lat = coalesce(${p.tutorial_lat ?? null}, tutorial_lat),
        tutorial_lng = coalesce(${p.tutorial_lng ?? null}, tutorial_lng),
        tutorial_dates = coalesce(${p.tutorial_dates !== undefined ? (p.tutorial_dates ? JSON.stringify(p.tutorial_dates) : null) : null}::jsonb, tutorial_dates),
        tutorial_fee_type = coalesce(${p.tutorial_fee_type ?? null}, tutorial_fee_type),
        tutorial_learnings = coalesce(${p.tutorial_learnings !== undefined ? JSON.stringify(p.tutorial_learnings) : null}::jsonb, tutorial_learnings),
        tutorial_things_to_bring = coalesce(${p.tutorial_things_to_bring ?? null}, tutorial_things_to_bring),
        tutorial_details = coalesce(${p.tutorial_details !== undefined ? JSON.stringify(p.tutorial_details) : null}::jsonb, tutorial_details),
        has_variations = coalesce(${p.has_variations ?? null}, has_variations),
        variation_pricing = coalesce(${p.variation_pricing ?? null}, variation_pricing),
        variations_data = coalesce(${p.variations_data !== undefined ? (p.variations_data ? JSON.stringify(p.variations_data) : null) : null}::jsonb, variations_data),
        materials_used = coalesce(${p.materials_used ?? null}, materials_used)
      where id = ${id} and artisan_id = ${artisanId}`;
    return;
  }
  const prod = store!.products.find((x) => x.id === id && x.artisan_id === artisanId);
  if (!prod) return;
  Object.assign(prod, Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined)));
}

/** Verification gating helper: which of these artisans are approved? */
export async function approvedArtisanIds(ids: number[]): Promise<Set<number>> {
  if (!ids.length) return new Set();
  if (usingPostgres) {
    const rows = await sql`select id from artisans where verification_status = 'approved' and id in ${sql(ids)}`;
    return new Set(rows.map((r) => num(r.id)));
  }
  return new Set(store!.artisans.filter((a) => a.verification_status === 'approved' && ids.includes(a.id)).map((a) => a.id));
}

export async function toggleProductStatus(artisanId: number, id: number): Promise<void> {
  if (usingPostgres) {
    // Never let the toggle resurrect a moderated product (pending_review) —
    // an artisan un-hiding a flagged product would bypass admin review.
    await sql`update products set status = case when status = 'active' then 'inactive' else 'active' end where id = ${id} and artisan_id = ${artisanId} and status in ('active','inactive')`;
    return;
  }
  const p = store!.products.find((x) => x.id === id && x.artisan_id === artisanId);
  if (p) p.status = p.status === 'active' ? 'inactive' : 'active';
}

export async function registerNfcTag(artisanId: number, productId: number, tagId: string): Promise<void> {
  if (usingPostgres) {
    await sql`update products set nfc_tag_id = ${tagId}, nfc_tag_status = 'active' where id = ${productId} and artisan_id = ${artisanId}`;
    return;
  }
  const p = store!.products.find((x) => x.id === productId && x.artisan_id === artisanId);
  if (p) { p.nfc_tag_id = tagId; p.nfc_tag_status = 'active'; }
}

export async function adminUpdateProduct(
  id: number,
  p: { name?: string; price?: number; category?: string | null; status?: 'active' | 'inactive' }
): Promise<{ ok: boolean; message?: string }> {
  invalidate('products:active:default');
  invalidate(`product:${id}`);
  const touchesDetails = p.name !== undefined || p.price !== undefined || p.category !== undefined;
  const LOCKED = 'This product already has orders, so only its status can be changed.';

  if (usingPostgres) {
    if (touchesDetails) {
      const used = await sql`select count(*)::int as n from order_items where product_id = ${id}`;
      if (num((used[0] as Record<string, unknown>).n) > 0) return { ok: false, message: LOCKED };
    }
    const rows = await sql`update products set
        name = coalesce(${p.name ?? null}, name),
        price = coalesce(${p.price ?? null}, price),
        category = ${p.category === undefined ? sql`category` : p.category},
        status = coalesce(${p.status ?? null}, status)
      where id = ${id} returning id`;
    return rows.length ? { ok: true } : { ok: false, message: 'Product not found.' };
  }

  const prod = store!.products.find((x) => x.id === id);
  if (!prod) return { ok: false, message: 'Product not found.' };
  if (touchesDetails && store!.order_items.some((x) => x.product_id === id)) return { ok: false, message: LOCKED };
  if (p.name !== undefined) prod.name = p.name;
  if (p.price !== undefined) prod.price = p.price;
  if (p.category !== undefined) prod.category = p.category;
  if (p.status !== undefined) prod.status = p.status;
  return { ok: true };
}

/** Hard delete. Refuses when the product has order history. */
export async function adminDeleteProduct(id: number): Promise<{ ok: boolean; message?: string }> {
  invalidate('products:active:default');
  invalidate(`product:${id}`);
  invalidate('admin:stats');
  if (usingPostgres) {
    const used = await sql`select count(*)::int as n from order_items where product_id = ${id}`;
    if (num((used[0] as Record<string, unknown>).n) > 0) {
      return {
        ok: false,
        message: 'This product is part of existing orders and cannot be deleted. Set it to Inactive instead.',
      };
    }
    try {
      await sql`delete from cart_items where product_id = ${id}`;
      await sql`update chat_conversations set product_id = null where product_id = ${id}`;
      const rows = await sql`delete from products where id = ${id} returning id`;
      return rows.length ? { ok: true } : { ok: false, message: 'Product not found.' };
    } catch (e) {
      return { ok: false, message: 'Could not delete: other records still reference this product.' };
    }
  }
  if (store!.order_items.some((x) => x.product_id === id)) {
    return { ok: false, message: 'This product is part of existing orders and cannot be deleted. Set it to Inactive instead.' };
  }
  const before = store!.products.length;
  store!.products = store!.products.filter((x) => x.id !== id);
  store!.cart_items = store!.cart_items.filter((x) => x.product_id !== id);
  store!.chat_conversations.forEach((c) => { if (c.product_id === id) c.product_id = null; });
  if (store!.products.length >= before) return { ok: false, message: 'Product not found.' };
  await removeDemoTutorialGallery(id);
  return { ok: true };
}

export interface ProductOrderSummary {
  total: number;
  active: number;
  recent: Array<{ order_id: number; customer_name: string | null; quantity: number; status: string; purchase_type: string; created_at: string }>;
}

export async function getProductOrderSummary(productId: number): Promise<ProductOrderSummary> {
  if (usingPostgres) {
    const rows = await sql`
      select oi.order_id, oi.quantity, oi.status, oi.purchase_type, o.created_at, u.name as customer_name
      from order_items oi
      join orders o on o.id = oi.order_id
      left join users u on u.id = o.customer_id
      where oi.product_id = ${productId}
      order by o.created_at desc`;
    const list = rows as unknown as Record<string, unknown>[];
    return {
      total: list.length,
      active: list.filter((r) => !['cancelled', 'delivered', 'received', 'attended', 'no_show'].includes(String(r.status))).length,
      recent: list.slice(0, 5).map((r) => ({
        order_id: num(r.order_id),
        customer_name: (r.customer_name as string) ?? null,
        quantity: num(r.quantity),
        status: String(r.status ?? 'pending'),
        purchase_type: String(r.purchase_type),
        created_at: tsString(r.created_at) ?? new Date().toISOString(),
      })),
    };
  }
  const items = store!.order_items.filter((x) => x.product_id === productId);
  const mapped = items
    .map((x) => {
      const o = store!.orders.find((oo) => oo.id === x.order_id);
      const u = o ? store!.users.find((uu) => uu.id === o.customer_id) : undefined;
      return {
        order_id: x.order_id,
        customer_name: u?.name ?? null,
        quantity: x.quantity,
        status: x.status ?? 'pending',
        purchase_type: x.purchase_type,
        created_at: o?.created_at ?? new Date().toISOString(),
      };
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  return {
    total: mapped.length,
    active: mapped.filter((r) => !['cancelled', 'delivered', 'received', 'attended', 'no_show'].includes(r.status)).length,
    recent: mapped.slice(0, 5),
  };
}


export async function getProductRatingStats(productIds: number[]): Promise<Record<number, { avg: number; count: number }>> {
  const ids = [...new Set(productIds)].sort((a, b) => a - b);
  if (!ids.length) return {};

  return cached(`product-rating-stats:${ids.join(',')}`, async () => {
    const out: Record<number, { avg: number; count: number }> = {};
    if (usingPostgres) {
      const rows = await sql`
        select product_id, avg(review_rating)::float as avg, count(*)::int as count
        from order_items
        where review_rating is not null and product_id = any(${ids})
        group by product_id`;
      for (const r of rows as unknown as Record<string, unknown>[]) {
        out[num(r.product_id)] = { avg: num(r.avg), count: num(r.count) };
      }
      return out;
    }
    const productIdSet = new Set(ids);
    const sums: Record<number, { total: number; count: number }> = {};
    for (const x of store!.order_items) {
      if (x.review_rating == null || !productIdSet.has(x.product_id)) continue;
      const s = (sums[x.product_id] ??= { total: 0, count: 0 });
      s.total += x.review_rating;
      s.count += 1;
    }
    for (const [id, s] of Object.entries(sums)) out[Number(id)] = { avg: s.total / s.count, count: s.count };
    return out;
  });
}