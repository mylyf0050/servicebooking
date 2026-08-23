# Service Booking + Deposit App

A booking + deposit collection app for local service businesses in Ghana —
salons, barbershops, spas, clinics. Customers pick a service and time slot,
pay a deposit via Paystack (card, Mobile Money, or bank transfer), and the
owner manages bookings on a password-protected dashboard with automatic SMS
reminders going out before each appointment.

## Stack

- **Next.js 16** (App Router, TypeScript)
- **PostgreSQL** via Prisma — works with Supabase or Neon's free tier
- **Paystack** for deposit collection (hosted checkout — handles card, MTN
  MoMo, Telecel Cash, AirtelTigo Money, and bank transfer without needing
  separate UI for each channel)
- **Arkesel** for SMS appointment reminders
- **Tailwind CSS v4** for styling
- **bcryptjs** + a signed session cookie for dashboard login (no external
  auth provider needed)

## Getting started

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env` and fill in:
   - `DATABASE_URL` — a Postgres connection string (Supabase/Neon both give
     you one on the free tier)
   - `PAYSTACK_SECRET_KEY` and `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY` — from your
     Paystack dashboard under **Settings → API Keys & Webhooks**. Use the
     test keys while you're building.
   - `NEXT_PUBLIC_BASE_URL` — `http://localhost:3000` for local dev
   - `SESSION_SECRET` and `CRON_SECRET` — any long random string each, e.g.
     `openssl rand -hex 32`
   - `ARKESEL_API_KEY` and `ARKESEL_SENDER_ID` — from your Arkesel dashboard

3. Push the schema and seed a demo business:

   ```bash
   npx prisma migrate dev --name init
   npm run db:seed
   ```

   This creates **Blessed Touch Salon** at `/blessed-touch` with three
   sample services (Box Braids, Wash & Set, Men's Fade), and sets its
   dashboard password to `demo1234`.

4. Start the dev server:

   ```bash
   npm run dev
   ```

   - Public booking page: `http://localhost:3000/blessed-touch`
   - Owner dashboard: `http://localhost:3000/dashboard/blessed-touch`
     (logs in at `/dashboard/blessed-touch/login`, password `demo1234`)

## Testing the Paystack webhook locally

Paystack needs a public URL to send webhooks to, so `/api/paystack/webhook`
won't receive anything until you tunnel it:

- Run `npx untun@latest tunnel http://localhost:3000` (or `ngrok http 3000`),
  then paste the resulting URL + `/api/paystack/webhook` into your Paystack
  dashboard under **Settings → API Keys & Webhooks**.
- Make a test payment (Paystack's test Mobile Money and test cards are in
  their docs), and watch the booking flip from `PENDING` to `CONFIRMED` on
  the dashboard.

Without the webhook reaching your app, a booking stays `PENDING` even after
a successful test payment — the webhook is what marks the deposit as paid.

## Dashboard login

Each business has one shared password (not per-staff accounts) stored as a
bcrypt hash on the `Business` row. There's no signup flow or "forgot
password" — set or change a password with:

```bash
npm run set-password -- <business-slug> <new-password>
```

Logging in sets a signed, httpOnly cookie valid for 12 hours. The dashboard
is protected two ways: `proxy.ts` redirects a logged-out visitor before the
page even renders (fast, but not the real gate — see the comment in that
file), and the dashboard page plus the booking-status-update route both
independently verify the same session token before touching any data. If
you ever remove or misconfigure `proxy.ts`, the app stays secure; you'd just
lose the instant redirect.

## SMS reminders and cleanup (cron jobs)

Two routes are meant to run on a schedule — see `vercel.json`:

- `/api/cron/send-reminders` — texts customers with a confirmed, paid
  booking starting in the next 36 hours who haven't been reminded yet.
- `/api/cron/cleanup-stale-bookings` — cancels `PENDING` bookings whose
  deposit was never paid, past the grace window.

Both are gated by `CRON_SECRET`: a request only runs the job if its
`Authorization` header matches `Bearer <CRON_SECRET>`. **On Vercel, this
happens automatically** — set `CRON_SECRET` as a project environment
variable and Vercel sends it on every cron invocation for you.

**Vercel's free Hobby tier only allows cron jobs to run once a day**, which
is why both schedules in `vercel.json` are daily rather than hourly — a
faster schedule gets silently rejected at deploy time on that tier. That's
why the reminder window is 36 hours instead of a tight 24: one daily run
still catches every booking happening "tomorrow." If you're on Vercel Pro
(or hosting elsewhere with your own scheduler — GitHub Actions on a cron
trigger works fine too), you can tighten both schedules in `vercel.json` and
shrink `REMINDER_LEAD_HOURS` in `lib/constants.ts` accordingly.

## Deploying (Vercel + Supabase/Neon)

1. Push this repo to GitHub, import it into Vercel.
2. Create a Postgres database (Supabase or Neon's free tier both work) and
   set `DATABASE_URL` in Vercel's project environment variables, along with
   every other variable from `.env.example`.
3. Run the migration against the production database once, from your local
   machine, pointed at the prod `DATABASE_URL`:
   ```bash
   npx prisma migrate deploy
   ```
4. Set your real `NEXT_PUBLIC_BASE_URL` to the deployed domain, and update
   your Paystack webhook URL (Settings → API Keys & Webhooks) to
   `https://<your-domain>/api/paystack/webhook`.
5. Deploy. Vercel picks up `vercel.json` automatically and registers the two
   cron jobs — check **Project → Settings → Cron Jobs** after the first
   deploy to confirm both are listed.
6. Set a password for each real business with `npm run set-password` (run
   locally, pointed at the prod `DATABASE_URL`, or via `vercel env pull`
   first).

## Known limitations

Honest gaps worth knowing about before this handles real customer money:

- **Shared password per business, not per-staff accounts.** Fine for one
  owner; if multiple staff need separate logins or you want an audit trail
  of who changed what, that needs real user accounts.
- **No brute-force protection on login beyond bcrypt's inherent slowness.**
  There's no lockout or rate limit on repeated password attempts. Low risk
  for a single-business pilot, worth revisiting if this scales up.
- **Arkesel integration is written against their publicly documented v2 API
  shape, not verified against a live account.** If reminders start failing,
  check the actual request/response against your Arkesel dashboard docs
  before assuming the rest of the integration is broken (see the comment in
  `lib/arkesel.ts`).
- **Phone numbers aren't format-validated** beyond "not empty" — a typo'd
  number will fail silently when the reminder cron tries to text it (it'll
  show up in that route's `failures` array, not as a booking-time error).
- **No automated tests.** Everything here was verified by a real build,
  live-tested proxy redirect, and manual code review, not a test suite.

## Project structure

```
app/
  [businessSlug]/              Public booking page for one business
    BookingFlow.tsx             The interactive service → time → deposit flow
    confirm/                    Post-payment confirmation page
  dashboard/[businessSlug]/     Owner dashboard (password-protected)
    login/                      Dashboard login page
  api/
    availability/                Computes open slots for a service + date
    bookings/                    Creates a booking + starts the Paystack transaction
      [id]/                      Booking status (polled by the confirm page) + status updates
    paystack/webhook/            Confirms payment, marks the booking CONFIRMED
    auth/login, auth/logout/     Dashboard session cookie handling
    cron/
      send-reminders/            SMS reminders — see "SMS reminders and cleanup" above
      cleanup-stale-bookings/    Cancels abandoned unpaid bookings
lib/
  prisma.ts                     Prisma client singleton
  paystack.ts                   Paystack API calls + webhook signature verification
  arkesel.ts                    SMS sending
  auth.ts                       Password hashing + signed session tokens
  cron-auth.ts                  Shared CRON_SECRET check for the cron routes
  constants.ts                  Grace period + reminder lead time, kept in one place
prisma/
  schema.prisma                  Business, Service, Booking models
  seed.ts                        Demo business + services + demo password
scripts/
  set-password.ts                CLI to set/change a business's dashboard password
proxy.ts                         Fast redirect for logged-out dashboard visitors (see above)
vercel.json                      Cron schedules for reminders + cleanup
```
