# PROJECT_STATUS – 034 Werkplek (Coworking Space Website)

**Status:** complete except the limitations below.

## Links
- Repo: https://github.com/ArmanGrigoryan/coworking (branch `main`)
- Live demo: https://coworking-zeta-bice.vercel.app (Vercel Hobby + Neon free Postgres)
- Demo logins (fake, password `demo1234`): `owner@coworking.demo`, `host@coworking.demo`; demo pass page `/en/pass/demo-pass-0001`

## Architecture
Plan (price, perks, pack days) / Member (plan, active) / Tour / DayPass (private token) plus the shell (User, Message, ActivityLog). Pure rules in `src/lib/rules.ts` (monthly cost per plan, recommendation with tie-break and break-even, pass capacity from hot desk members, bookable pass days around 09:00, cancellation window across weekends and DST, tour slots with notice and range, closing rules), shared by the server and the browser recommender; `src/lib/cowork.ts` is the service layer (lock per pass day, status-guarded updates). Database: CHECKs on prices and member plans, and partial unique indexes (one booked tour per slot, one booked pass per person and day).

## Verified (actually run)
- `npx vitest run`: 19 passed (9 rules: all plan costs, recommendation and ties, break-even, capacity arithmetic, bookable days and the 09:00 rule, cancellation windows incl. Sunday cutoffs, tour slots with notice/range/taken, closing rules; 10 integration: passes left from members and bookings, 3 simultaneous requests for 2 desks → 2, cancel frees a desk, one pass per person and day, refusals and daily limit, free/late/closed cancellation and staff closing, tour slots and 3 simultaneous requests → 1, slot validation and per-email limit, closing tours, cancelled slot reusable, member and plan validation, prices read from plans).
- Playwright e2e locally: 5 passed (EN/NL/FR, SEO, JSON-LD, plans and prices; recommender for 1, 3, 12, 20 and 0 days; tour booking, slot disappearing for others, spam, host cannot mark done early and cancels, hour returns; day pass with live desks left, duplicate refusal, host capacity, free cancellation giving the desk back, weekend refused; owner adds member and edits perks, staff blocked, message inbox).
- Playwright e2e against the production URL: 5 passed.
- `npm run build`, `npx tsc --noEmit`, `npx eslint src prisma e2e` clean; `node scripts/check-i18n.mjs` ok (199 keys per language). axe-core: 0 violations on /en /nl /fr, plans, tour, pass, contact, login, privacy and the demo pass page.

## Known limitations
- No payments, emails or door access; membership is a list, not billing; no meeting rooms or events.
- Lighthouse not run. Demo and production share one Neon database; `npx prisma db seed` resets it (dates relative to the day it runs); e2e restores the dedicated desk perks.
