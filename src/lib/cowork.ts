// The coworking space's service layer: day passes against the desks that members leave free, tours with one slot per time,
// members, and the plans with their prices.
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { dayString, isSpam, parseDay, todayIn, validEmail, validName, validPhone } from "@/lib/common";
import { AppError, inTx, isUnique, lock, log, text, lines } from "@/lib/svc";
import { brusselsClock, canClose, isTourSlot, passBookable, passCancel, passCapacity, tourSlots, type Prices } from "@/lib/rules";

export const activePlans = () => db.plan.findMany({ where: { active: true }, orderBy: { position: "asc" } });

/** The prices the recommender uses, read from the plans in the database. */
export async function prices(): Promise<Prices> {
  const rows = await db.plan.findMany();
  const by = (code: string) => rows.find((r) => r.code === code);
  return { dayPass: by("DAY_PASS")?.priceCents ?? 0, flexPack: by("FLEX_10")?.priceCents ?? 0, flexDays: by("FLEX_10")?.packDays ?? 10, hotDesk: by("HOT_DESK")?.priceCents ?? 0, dedicated: by("DEDICATED")?.priceCents ?? 0 };
}

export const hotDeskMembers = () => db.member.count({ where: { planCode: "HOT_DESK", active: true } });

/** Day passes still on offer on a day: the shared desks minus the members' expected presence minus the passes already booked. */
export async function passesLeft(day: Date, tx: Pick<typeof db, "member" | "dayPass"> = db) {
  const [hot, booked] = await Promise.all([tx.member.count({ where: { planCode: "HOT_DESK", active: true } }), tx.dayPass.count({ where: { day, status: { in: ["BOOKED", "USED"] } } })]);
  const capacity = passCapacity(hot);
  return { capacity, booked, left: Math.max(0, capacity - booked) };
}

const passInput = z.object({ name: z.string().trim(), email: z.string().trim(), date: z.string(), locale: z.enum(["en", "nl", "fr"]).default("en"), website: z.string().optional() });

/** Books a day pass. Runs under a lock per day so simultaneous requests cannot book more passes than there are desks. */
export async function bookPass(raw: unknown, now = new Date()) {
  const p = passInput.safeParse(raw);
  if (!p.success) throw new AppError("INVALID");
  const i = p.data;
  if (isSpam(i.website)) throw new AppError("SPAM");
  if (!validName(i.name) || !validEmail(i.email)) throw new AppError("INVALID");
  const day = parseDay(i.date);
  if (!day) throw new AppError("INVALID");
  if (!passBookable(day, now)) throw new AppError("BAD_DATE");
  const email = i.email.toLowerCase();
  if ((await db.dayPass.count({ where: { email, createdAt: { gte: new Date(now.getTime() - 86_400_000) } } })) >= 5) throw new AppError("TOO_MANY");
  return inTx(async (tx) => {
    await lock(tx, `passday:${dayString(day)}`);
    if ((await passesLeft(day, tx as typeof db)).left <= 0) throw new AppError("FULL");
    try {
      const pass = await tx.dayPass.create({ data: { token: randomBytes(12).toString("base64url"), name: i.name, email, day, locale: i.locale, createdAt: now } });
      await log(tx, "visitor", "pass.booked", "DayPass", pass.id, `#${pass.passNo}`);
      return pass;
    } catch (e) {
      if (isUnique(e)) throw new AppError("DUPLICATE"); // one pass per person and day (partial unique index)
      throw e;
    }
  });
}
export const passByToken = (token: string) => db.dayPass.findUnique({ where: { token } });

/** Cancel from the private link: free until 18:00 the day before; later it still works but the pass is flagged late. */
export async function cancelPass(token: string, now = new Date()) {
  const pass = await db.dayPass.findUnique({ where: { token } });
  if (!pass) throw new AppError("NOT_FOUND");
  const c = passCancel(pass.day, now);
  if (pass.status !== "BOOKED" || !c.allowed) throw new AppError("BAD_STATE");
  const r = await db.dayPass.updateMany({ where: { id: pass.id, status: "BOOKED" }, data: { status: "CANCELLED", lateCancel: c.late } });
  if (r.count === 0) throw new AppError("BAD_STATE");
  await log(db, pass.email, c.late ? "pass.cancelled.late" : "pass.cancelled", "DayPass", pass.id);
  return c;
}
/** Staff mark a pass used or no-show, only on or after its day. */
export async function closePass(id: string, to: "USED" | "NO_SHOW", actor: string, now = new Date()) {
  const pass = await db.dayPass.findUnique({ where: { id } });
  if (!pass) throw new AppError("NOT_FOUND");
  if (!canClose(pass.status, to)) throw new AppError("BAD_STATE");
  if (brusselsClock(now).day.getTime() < pass.day.getTime()) throw new AppError("NOT_STARTED");
  const r = await db.dayPass.updateMany({ where: { id, status: "BOOKED" }, data: { status: to } });
  if (r.count === 0) throw new AppError("BAD_STATE");
  await log(db, actor, `pass.${to.toLowerCase()}`, "DayPass", id);
}

// ---- Tours ----

export async function freeTourSlots(day: string, now = new Date()) {
  const d = parseDay(day);
  if (!d) return [];
  const next = new Date(d.getTime() + 2 * 86_400_000);
  const taken = (await db.tour.findMany({ where: { status: "BOOKED", start: { gte: new Date(d.getTime() - 86_400_000), lt: next } }, select: { start: true } })).map((t) => t.start);
  return tourSlots(day, taken, now);
}

const tourInput = z.object({ name: z.string().trim(), email: z.string().trim(), phone: z.string().trim(), start: z.string(), locale: z.enum(["en", "nl", "fr"]).default("en"), website: z.string().optional() });

/** One tour per time slot: a second booking of the same hour is refused (also by a partial unique index). */
export async function bookTour(raw: unknown, now = new Date()) {
  const p = tourInput.safeParse(raw);
  if (!p.success) throw new AppError("INVALID");
  const i = p.data;
  if (isSpam(i.website)) throw new AppError("SPAM");
  if (!validName(i.name) || !validEmail(i.email) || !i.phone || !validPhone(i.phone)) throw new AppError("INVALID");
  const start = new Date(i.start);
  if (Number.isNaN(start.getTime())) throw new AppError("INVALID");
  if (!isTourSlot(start, now)) throw new AppError("NOT_OFFERED");
  const email = i.email.toLowerCase();
  if ((await db.tour.count({ where: { email, status: "BOOKED", start: { gt: now } } })) >= 2) throw new AppError("TOO_MANY");
  try {
    const t = await db.tour.create({ data: { name: i.name, email, phone: i.phone, start, locale: i.locale, createdAt: now } });
    await log(db, "visitor", "tour.booked", "Tour", t.id, `#${t.tourNo}`);
    return t;
  } catch (e) {
    if (isUnique(e)) throw new AppError("SLOT_TAKEN");
    throw e;
  }
}
/** Staff close a tour: done or no-show only after it started; cancelling is possible until it starts. */
export async function closeTour(id: string, to: "DONE" | "NO_SHOW" | "CANCELLED", actor: string, now = new Date()) {
  const t = await db.tour.findUnique({ where: { id } });
  if (!t) throw new AppError("NOT_FOUND");
  if (!canClose(t.status, to)) throw new AppError("BAD_STATE");
  const started = now.getTime() >= t.start.getTime();
  if ((to === "CANCELLED" && started) || (to !== "CANCELLED" && !started)) throw new AppError(to === "CANCELLED" ? "BAD_STATE" : "NOT_STARTED");
  const r = await db.tour.updateMany({ where: { id, status: "BOOKED" }, data: { status: to } });
  if (r.count === 0) throw new AppError("BAD_STATE");
  await log(db, actor, `tour.${to.toLowerCase()}`, "Tour", id);
}

// ---- Members and plans ----

const memberInput = z.object({ name: text(2, 80), email: z.string().trim(), planCode: z.enum(["FLEX_10", "HOT_DESK", "DEDICATED"]), active: z.boolean().default(true) });
export async function createMember(raw: unknown, actor: string) {
  const p = memberInput.safeParse(raw);
  if (!p.success || !validEmail(p.data.email)) throw new AppError("INVALID");
  try {
    const m = await db.member.create({ data: { ...p.data, email: p.data.email.toLowerCase() } });
    await log(db, actor, "member.created", "Member", m.id);
    return m;
  } catch (e) {
    if (isUnique(e)) throw new AppError("DUPLICATE");
    throw e;
  }
}
export async function updateMember(id: string, raw: unknown, actor: string) {
  const p = memberInput.omit({ email: true }).safeParse(raw);
  if (!p.success) throw new AppError("INVALID");
  if (!(await db.member.findUnique({ where: { id } }))) throw new AppError("NOT_FOUND");
  await db.member.update({ where: { id }, data: p.data });
  await log(db, actor, "member.updated", "Member", id);
}

const planInput = z.object({ euros: z.coerce.number().min(0).max(5000), perksEn: z.string(), perksNl: z.string(), perksFr: z.string(), active: z.boolean().default(true) });
export async function updatePlan(id: string, raw: unknown, actor: string) {
  const p = planInput.safeParse(raw);
  if (!p.success) throw new AppError("INVALID");
  const [en, nl, fr] = [lines(p.data.perksEn), lines(p.data.perksNl), lines(p.data.perksFr)];
  if (!en.length || !nl.length || !fr.length || [...en, ...nl, ...fr].some((x) => x.length > 80)) throw new AppError("INVALID");
  if (!(await db.plan.findUnique({ where: { id } }))) throw new AppError("NOT_FOUND");
  await db.plan.update({ where: { id }, data: { priceCents: Math.round(p.data.euros * 100), perksEn: en, perksNl: nl, perksFr: fr, active: p.data.active } });
  await log(db, actor, "plan.updated", "Plan", id);
}

export async function stats(now = new Date()) {
  const today = todayIn(now);
  const [tours, passes, hot, members] = await Promise.all([
    db.tour.count({ where: { status: "BOOKED", start: { gt: now } } }),
    passesLeft(today),
    hotDeskMembers(),
    db.member.count({ where: { active: true } }),
  ]);
  return { tours, passes, hot, members };
}
