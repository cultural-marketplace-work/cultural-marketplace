# Migration & Architecture

## Stack
- **Next.js 15 App Router** (`web/`) — pages + route handlers, custom JWT cookie auth (jose)
- **Supabase Postgres** (`supabase/migrations/0001_schema.sql`) — full schema from the MariaDB dump: identity PKs preserved, enums → text+CHECK, JSON-in-text → jsonb, FKs/indexes/RLS/updated_at triggers added
- **face-api/** — FastAPI wrapper around legacy `scripts/face_verify.py` (`/verify`, `/check-duplicate`)
- **scripts/migrate/** — streaming MariaDB→Postgres importer, PK-preserving, `$2y` bcrypt hashes kept verbatim

## Dual data layer
`web/src/lib/db.ts` picks a backend at runtime:
- `DATABASE_URL` set → Postgres via `postgres` driver (production/Supabase)
- unset → **in-memory demo store** seeded from `DATABASE/online_marketplace.sql` (dev/preview with zero external services)

Route handlers are written once against the shared `db.*` surface.

Order item status changes are recorded by the `0028_order_item_status_history.sql`
trigger, while courier milestones remain in `shipments.status_history`. The customer
orders page combines both sources into each item's chronological activity timeline.

## Auth mapping (PHP session → JWT cookie)
Legacy session keys `id, name, role, isLoggedIn` map 1:1 to the JWT payload.
Guards live in `web/src/middleware.ts` for `/customer/*`, `/artisan/*`, `/admin/*`.
Passwords: bcryptjs verifies legacy `$2y$` hashes (normalized to `$2b$` in-memory) —
**existing users log in with their old passwords**.

## Account storage
- `users` stores customer and admin accounts; `artisans` stores artisan credentials, profiles, and verification state.
- Migration `0014_account_table_consolidation.sql` copies legacy customer/admin records into `users`, preserves artisan profiles and notifications, then removes the legacy `customers` and `admins` tables.
- Artisan sessions resolve against the artisan's email so existing sessions remain valid when legacy user and artisan IDs differ.

## Preserved business rules
- Tutorial bookings force GCash (checkout validation + server-side rule)
- GCash orders sit in `awaiting_payment` until admin verifies (mock flow auto-pays with SIM- reference)
- Paid simulated orders create one `virtual_transactions` record and per-item `artisan_earnings` records. The configured commission rate (5% by default) is snapshotted for each transaction; these records do not move real money.
- Artisans are notified on COD orders immediately, on GCash only after verification
- Workshop order items get ticket codes; NFC tags map to `/verify/[tagId]`
- OTP registration: 6-digit, 10-minute expiry, stored in `pending_registrations` (was PHP session)
- Artisan accounts can be created before verification. New accounts remain registered/not verified, are excluded from the admin review queue until an application is submitted, and cannot use the artisan portal until approved. Verification is completed while signed in through `/artisan-verification`.
- Artisan verification proceeds through ID upload, browser-local OCR, applicant details, selfie/face review, and Indigenous affiliation/craft evidence; submissions remain pending admin approval. OCR results are advisory, and ID images are not sent to an OCR provider.

## Configuration (web/.env.example)
`DATABASE_URL`, `JWT_SECRET`, `FACE_API_URL`, `FACE_EMBEDDING_SECRET`, `PAYMENTS_MODE`, `PAYMONGO_SECRET_KEY`, `RESEND_API_KEY`, `OTP_FROM_EMAIL`, `NEXT_PUBLIC_SITE_URL`

## Costs
All code free/open-source (MIT/Apache/BSD). Free-tier caveats and the zero-cost
Oracle Always Free production path are documented in the approved plan — dev/demo
runs fully free on this dual-layer setup.

## Remaining phases (documented in ROUTE_MAP.md phase tags)
- P5b: artisan experiences calendar, bookings, reviews, tutorial attendees
- P6b: remaining admin sections (customers, experiences, bookings, reports, categories, homepage, reviews, NFC admin, analytics, announcements, settings, profile)
- File uploads: Supabase Storage buckets + path rewrite (schema columns ready)
- PayMongo live mode behind `PAYMENTS_MODE=paymongo`
