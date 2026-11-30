// Pure coworking rules (no database): which plan is cheapest for the days you work, how many day passes are left when members share the
// desks, tour slots, which days can be booked and when a day pass can be cancelled for free.
import { addDays, brusselsToUtc, dayString, formatMinute, parseDay, weekdayOf } from "./common";

export function brusselsClock(at: Date): { day: Date; weekday: number; minute: number } {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(at).map((x) => [x.type, x.value]));
  const day = parseDay(`${p.year}-${p.month}-${p.day}`)!;
  return { day, weekday: weekdayOf(day), minute: Number(p.hour) * 60 + Number(p.minute) };
}

// ---- Plans ----

export type PlanCode = "DAY_PASS" | "FLEX_10" | "HOT_DESK" | "DEDICATED";
export type Prices = { dayPass: number; flexPack: number; flexDays: number; hotDesk: number; dedicated: number };
export const FLEX_MONTHS = 3; // a flex pack is valid for three months

/** What each plan costs per month (in cents) for someone who comes `days` days a month. */
export function monthlyCosts(days: number, p: Prices): Record<PlanCode, number> {
  const packs = Math.ceil((days * FLEX_MONTHS) / p.flexDays);
  return { DAY_PASS: days * p.dayPass, FLEX_10: Math.round((packs * p.flexPack) / FLEX_MONTHS), HOT_DESK: days > 0 ? p.hotDesk : 0, DEDICATED: days > 0 ? p.dedicated : 0 };
}
export const validDays = (n: number) => Number.isInteger(n) && n >= 1 && n <= 23;

/**
 * The cheapest of day pass, flex pack and hot desk for the days per month; on a tie the more flexible plan wins. Coming 18 days or more
 * also suggests a dedicated desk (a hint: your own desk, 24/7, is not only about the price).
 */
export function recommend(days: number, p: Prices): { plan: PlanCode; costCents: number; costs: Record<PlanCode, number>; ownDeskHint: boolean } {
  const costs = monthlyCosts(days, p);
  const order: PlanCode[] = ["DAY_PASS", "FLEX_10", "HOT_DESK"];
  const plan = order.reduce((best, c) => (costs[c] < costs[best] ? c : best), order[0]);
  return { plan, costCents: costs[plan], costs, ownDeskHint: days >= 18 };
}
/** The number of days a month from which the monthly plan is cheaper than day passes. */
export const breakEvenDays = (monthlyCents: number, dayPassCents: number) => Math.ceil(monthlyCents / dayPassCents);

// ---- Desks and day passes ----

export const DESKS = 40;
export const PRESENCE_PERCENT = 60; // a hot desk member is in on 60% of the weekdays, on average
/** Day passes on offer: the shared desks minus what hot desk members are expected to use (rounded up). */
export const passCapacity = (hotMembers: number, desks = DESKS) => Math.max(0, desks - Math.ceil((hotMembers * PRESENCE_PERCENT) / 100));

export const OPEN_FROM_MINUTE = 9 * 60;
/** Passes are for Monday to Friday, up to 30 days ahead; today is possible until 09:00, otherwise from tomorrow. */
export function passBookable(day: Date, now: Date): boolean {
  if (weekdayOf(day) > 5) return false;
  const { day: today, minute } = brusselsClock(now);
  const earliest = minute < OPEN_FROM_MINUTE ? today : addDays(today, 1);
  return day.getTime() >= earliest.getTime() && day.getTime() <= addDays(today, 30).getTime();
}
/** Free until 18:00 the day before; later it is still possible until 09:00 on the day but the pass counts as lost (late); after that closed. */
export function passCancel(day: Date, now: Date): { allowed: boolean; late: boolean } {
  const cutoff = brusselsToUtc(`${dayString(addDays(day, -1))}T18:00`)!;
  const open = brusselsToUtc(`${dayString(day)}T09:00`)!;
  if (now.getTime() <= cutoff.getTime()) return { allowed: true, late: false };
  return now.getTime() < open.getTime() ? { allowed: true, late: true } : { allowed: false, late: false };
}

// ---- Tours ----

export const TOUR_HOURS = [10, 11, 12, 13, 14, 15];
export const TOUR_MIN_AHEAD_HOURS = 24;
export const TOUR_MAX_DAYS = 14;
/** The free tour times of a day (Monday to Friday, hourly from 10:00 to 15:00), at least 24 hours ahead and at most 14 days. */
export function tourSlots(day: string, taken: Date[], now: Date): { start: Date; label: string }[] {
  const d = parseDay(day);
  if (!d || weekdayOf(d) > 5) return [];
  const earliest = now.getTime() + TOUR_MIN_AHEAD_HOURS * 3_600_000;
  const latest = now.getTime() + TOUR_MAX_DAYS * 86_400_000;
  const out: { start: Date; label: string }[] = [];
  for (const h of TOUR_HOURS) {
    const start = brusselsToUtc(`${day}T${formatMinute(h * 60)}`);
    if (!start || start.getTime() < earliest || start.getTime() > latest) continue;
    if (taken.some((t) => t.getTime() === start.getTime())) continue;
    out.push({ start, label: formatMinute(h * 60) });
  }
  return out;
}
/** Is `start` a tour time that is on offer (ignoring what is taken)? */
export function isTourSlot(start: Date, now: Date): boolean {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels", year: "numeric", month: "2-digit", day: "2-digit" }).format(start);
  return tourSlots(day, [], now).some((s) => s.start.getTime() === start.getTime());
}

export const TOUR_STATUSES = ["BOOKED", "DONE", "NO_SHOW", "CANCELLED"] as const;
export const PASS_STATUSES = ["BOOKED", "USED", "NO_SHOW", "CANCELLED"] as const;
export type TourStatus = (typeof TOUR_STATUSES)[number];
export type PassStatus = (typeof PASS_STATUSES)[number];
/** A booked tour or pass can end in one of the three other states, nothing else changes. */
export const canClose = (from: string, to: string) => from === "BOOKED" && to !== "BOOKED" && ["DONE", "USED", "NO_SHOW", "CANCELLED"].includes(to);
