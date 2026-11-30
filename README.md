# Werkplek – coworking space in Ghent

A demo coworking site that is honest about price and space: it tells you the cheapest plan for the number of days you actually work, only sells day passes for desks that members leave free, and gives each tour hour to one visitor.

All plans, members and desks are fictional. No emails are sent and no payments are taken.

## Features

**Public site (EN / NL / FR)**
- Plans: day pass, flex pack (10 days, valid three months), hot desk and dedicated desk, with prices and perks from the database.
- **Plan recommender:** days per month → the monthly cost of every plan, the cheapest of day pass / flex pack / hot desk highlighted, the break-even point of a hot desk against day passes, and a hint for your own desk from 18 days.
- **Day pass:** pick a weekday, see "n of N day passes left" with a meter, book with name and email, get a private page to cancel. **Tour:** pick a weekday, see the free hours (10:00–15:00), book one.
- Contact form (honeypot, limits). Pass pages (private links) and thank-you pages are `noindex`; the sitemap lists public pages only.

**Staff area (`/{lang}/admin`, roles OWNER and STAFF = community host)**
- Dashboard: upcoming tours, passes booked today, passes still on offer, hot desk members, active members.
- Tours: mark done or no-show once started, cancel before the start (the hour opens again). Day passes: mark used or no-show on the day; the capacity for today is shown. Messages inbox.
- Owner only: members (plan, active) and plans (price, perks per language, on sale), activity log.

## Rules (tested)
- Day passes on offer = 40 shared desks minus the expected presence of hot desk members (60% each, rounded up). Bookings run under a lock per day (3 simultaneous requests for the last 2 passes → 2 win); one pass per person and day (partial unique index); a cancelled pass frees its desk. Weekdays only, up to 30 days ahead, today only before 09:00.
- Day pass cancelling: free until 18:00 the day before (also across a weekend); later until 09:00 it is flagged "late" and counts as used; after that closed.
- Tours: Monday to Friday, hourly 10:00–15:00 in Brussels time (also after the clock change), at least 24 hours ahead and up to 14 days; one tour per hour (partial unique index; 3 simultaneous requests → 1); 2 open tours per email; done/no-show only after the start, cancelling only before it.
- Recommender: monthly cost of a flex pack = packs needed over three months ÷ 3; ties go to the more flexible plan.

## Stack
Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · PostgreSQL + Prisma 7 · Auth.js v5 · Zod · Vitest · Playwright. Shared shell (`src/lib/common.ts`, `svc.ts`, `admin-run.ts`, contact form, messages inbox) plus the coworking domain in `src/lib/rules.ts` (pure, also used in the browser) and `cowork.ts` (service). Dictionaries are generated from `scripts/dictionary.py`.

## Run locally
```bash
npm install
cp .env.example .env        # fill in DATABASE_URL, DIRECT_URL, AUTH_SECRET
npx prisma migrate deploy
npx prisma db seed          # demo data; also resets it (dates relative to today)
npm run dev
```
Demo logins (fake, password `demo1234`): `owner@coworking.demo`, `host@coworking.demo`. Demo pass page: `/en/pass/demo-pass-0001`.

## Tests
```bash
npx vitest run              # 9 rule unit tests + 10 integration tests (use the configured database)
npm run build && npx playwright test
BASE_URL=https://your-deployment.vercel.app npx playwright test
node scripts/check-i18n.mjs
```

## Deploy
Vercel (Hobby) + Neon (free Postgres). Set `DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET`, `AUTH_TRUST_HOST=true`, `NEXT_PUBLIC_SITE_URL`.

## Limitations
No payments (passes are paid at the desk), emails or door access; membership is an administrative list, not a billing system; no meeting rooms or events (a separate project covers room booking).
