import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "./db";
import { bookPass, bookTour, cancelPass, closePass, closeTour, createMember, freeTourSlots, hotDeskMembers, passesLeft, prices, stats, updateMember, updatePlan } from "./cowork";
import { codeOf } from "./svc";
import { parseDay } from "./common";

const stamp = Date.now().toString(36);
let n = 0;
const mail = () => `it${++n}-${stamp}@it.example`;
const now = new Date("2040-03-15T10:00:00Z"); // a Thursday 11:00 CET
const pass = (date: string, over: Record<string, unknown> = {}) => ({ name: "IT Guest", email: mail(), date, ...over });
const tour = (start: string, over: Record<string, unknown> = {}) => ({ name: "IT Visitor", email: mail(), phone: "+32 470 12 34 56", start, ...over });
const D = (s: string) => parseDay(s)!;
let extraMembers = 0;

beforeAll(async () => {
  // push the number of hot desk members to 63, which leaves 2 day passes (40 - ceil(37.8))
  const have = await hotDeskMembers();
  extraMembers = Math.max(0, 63 - have);
  await db.member.createMany({ data: Array.from({ length: extraMembers }, (_, k) => ({ name: `IT Hot ${k}`, email: `ithot${k}-${stamp}@it.example`, planCode: "HOT_DESK" })) });
});
afterAll(async () => {
  await db.dayPass.deleteMany({ where: { email: { endsWith: "@it.example" } } });
  await db.tour.deleteMany({ where: { email: { endsWith: "@it.example" } } });
  await db.member.deleteMany({ where: { email: { endsWith: "@it.example" } } });
  await db.activityLog.deleteMany({ where: { actor: { in: ["it", "visitor"] }, createdAt: { gte: new Date(Date.now() - 3_600_000) } } });
  await db.$disconnect();
});

describe("day passes", () => {
  it("counts the passes left from the desks, the hot desk members and the passes booked", async () => {
    const day = D("2040-04-10");
    expect(await passesLeft(day)).toEqual({ capacity: 2, booked: 0, left: 2 });
  });
  it("books until the desks are gone; simultaneous requests cannot overbook; a cancelled pass frees a desk", async () => {
    const date = "2040-04-10"; // a Tuesday
    const r = await Promise.all([1, 2, 3].map(() => codeOf(bookPass(pass(date), now))));
    expect(r.filter((x) => x === "OK")).toHaveLength(2);
    expect(r.filter((x) => x === "FULL")).toHaveLength(1);
    expect((await passesLeft(D(date))).left).toBe(0);
    const booked = await db.dayPass.findFirstOrThrow({ where: { day: D(date), email: { endsWith: "@it.example" } } });
    expect(await codeOf(cancelPass(booked.token, now))).toBe("OK"); // far ahead: free
    expect((await passesLeft(D(date))).left).toBe(1);
    expect(await codeOf(bookPass(pass(date), now))).toBe("OK");
  });
  it("one pass per person and day, and the usual refusals", async () => {
    const e = mail();
    expect(await codeOf(bookPass(pass("2040-04-11", { email: e }), now))).toBe("OK");
    expect(await codeOf(bookPass(pass("2040-04-11", { email: e.toUpperCase() }), now))).toBe("DUPLICATE");
    expect(await codeOf(bookPass(pass("2040-03-15", { email: mail() }), now))).toBe("BAD_DATE"); // today, after 09:00
    expect(await codeOf(bookPass(pass("2040-03-17", { email: mail() }), now))).toBe("BAD_DATE"); // Saturday
    expect(await codeOf(bookPass(pass("2040-05-01", { email: mail() }), now))).toBe("BAD_DATE"); // too far
    expect(await codeOf(bookPass(pass("2040-04-11", { name: "I" }), now))).toBe("INVALID");
    expect(await codeOf(bookPass(pass("2040-04-11", { website: "http://spam" }), now))).toBe("SPAM");
    const many = mail();
    const codes: string[] = [];
    for (const day of ["2040-03-20", "2040-03-21", "2040-03-22", "2040-03-23", "2040-03-26", "2040-03-27"]) codes.push(await codeOf(bookPass(pass(day, { email: many }), now)));
    expect(codes.filter((c) => c === "OK").length + codes.filter((c) => c === "FULL").length).toBeGreaterThanOrEqual(5);
    expect(codes[5]).toBe("TOO_MANY");
  });
  it("cancels free until 18:00 the day before, late until 09:00, and not after; staff close it only on its day", async () => {
    const a = await bookPass(pass("2040-04-12"), now);
    const b = await bookPass(pass("2040-04-12"), now).catch(() => null);
    const free = await cancelPass(a.token, new Date("2040-04-11T16:00:00Z")); // before 18:00 CEST (16:00Z)
    expect(free).toEqual({ allowed: true, late: false });
    expect(await codeOf(cancelPass(a.token, now))).toBe("BAD_STATE"); // already cancelled
    if (b) {
      expect(await cancelPass(b.token, new Date("2040-04-11T16:30:00Z"))).toEqual({ allowed: true, late: true });
      expect((await db.dayPass.findUniqueOrThrow({ where: { id: b.id } })).lateCancel).toBe(true);
    }
    const c = await bookPass(pass("2040-04-12"), now);
    expect(await codeOf(cancelPass(c.token, new Date("2040-04-12T07:00:00Z")))).toBe("BAD_STATE"); // 09:00 CEST has passed
    expect(await codeOf(closePass(c.id, "USED", "it", new Date("2040-04-11T10:00:00Z")))).toBe("NOT_STARTED");
    expect(await codeOf(closePass(c.id, "USED", "it", new Date("2040-04-12T10:00:00Z")))).toBe("OK");
    expect(await codeOf(closePass(c.id, "NO_SHOW", "it", new Date("2040-04-12T10:00:00Z")))).toBe("BAD_STATE");
    expect(await codeOf(cancelPass("bad-token", now))).toBe("NOT_FOUND");
  });
});

describe("tours", () => {
  it("lists free slots and hides a booked one", async () => {
    const before = (await freeTourSlots("2040-03-20", now)).map((s) => s.label);
    expect(before).toEqual(["10:00", "11:00", "12:00", "13:00", "14:00", "15:00"]);
    await bookTour(tour("2040-03-20T09:00:00.000Z"), now); // 10:00 CET
    expect((await freeTourSlots("2040-03-20", now)).map((s) => s.label)).not.toContain("10:00");
  });
  it("gives each time slot to one visitor, also when they ask at the same moment", async () => {
    expect(await codeOf(bookTour(tour("2040-03-20T09:00:00.000Z"), now))).toBe("SLOT_TAKEN");
    const r = await Promise.all([1, 2, 3].map(() => codeOf(bookTour(tour("2040-03-21T10:00:00.000Z"), now))));
    expect(r.filter((x) => x === "OK")).toHaveLength(1);
    expect(r.filter((x) => x === "SLOT_TAKEN")).toHaveLength(2);
  });
  it("only offers real slots and limits open tours per email", async () => {
    expect(await codeOf(bookTour(tour("2040-03-20T09:30:00.000Z"), now))).toBe("NOT_OFFERED"); // off the hour
    expect(await codeOf(bookTour(tour("2040-03-23T23:00:00.000Z"), now))).toBe("NOT_OFFERED"); // night
    expect(await codeOf(bookTour(tour("2040-03-24T09:00:00.000Z"), now))).toBe("NOT_OFFERED"); // Saturday
    expect(await codeOf(bookTour(tour("garbage"), now))).toBe("INVALID");
    expect(await codeOf(bookTour(tour("2040-03-22T09:00:00.000Z", { phone: "" }), now))).toBe("INVALID");
    expect(await codeOf(bookTour(tour("2040-03-22T09:00:00.000Z", { website: "http://spam" }), now))).toBe("SPAM");
    const e = mail();
    expect(await codeOf(bookTour(tour("2040-03-22T09:00:00.000Z", { email: e }), now))).toBe("OK");
    expect(await codeOf(bookTour(tour("2040-03-22T10:00:00.000Z", { email: e }), now))).toBe("OK");
    expect(await codeOf(bookTour(tour("2040-03-22T11:00:00.000Z", { email: e }), now))).toBe("TOO_MANY");
  });
  it("closes tours: done only after the start, cancelling only before it", async () => {
    const t = await bookTour(tour("2040-03-23T09:00:00.000Z"), now);
    expect(await codeOf(closeTour(t.id, "DONE", "it", new Date("2040-03-23T08:59:00Z")))).toBe("NOT_STARTED");
    expect(await codeOf(closeTour(t.id, "CANCELLED", "it", new Date("2040-03-23T09:00:00Z")))).toBe("BAD_STATE");
    expect(await codeOf(closeTour(t.id, "DONE", "it", new Date("2040-03-23T09:00:00Z")))).toBe("OK");
    expect(await codeOf(closeTour(t.id, "NO_SHOW", "it", new Date("2040-03-23T10:00:00Z")))).toBe("BAD_STATE");
    const c = await bookTour(tour("2040-03-23T10:00:00.000Z"), now);
    expect(await codeOf(closeTour(c.id, "CANCELLED", "it", now))).toBe("OK");
    expect(await codeOf(bookTour(tour("2040-03-23T10:00:00.000Z"), now))).toBe("OK"); // the cancelled slot is free again
    expect(await codeOf(closeTour("missing", "DONE", "it", now))).toBe("NOT_FOUND");
  });
});

describe("members and plans", () => {
  it("keeps one member per email and lets the plan or status change", async () => {
    const m = await createMember({ name: "IT Member", email: mail(), planCode: "HOT_DESK" }, "it");
    expect(await codeOf(createMember({ name: "IT Again", email: m.email.toUpperCase(), planCode: "FLEX_10" }, "it"))).toBe("DUPLICATE");
    expect(await codeOf(createMember({ name: "IT Bad", email: "nope", planCode: "HOT_DESK" }, "it"))).toBe("INVALID");
    expect(await codeOf(createMember({ name: "IT Bad", email: mail(), planCode: "DAY_PASS" }, "it"))).toBe("INVALID");
    const before = await hotDeskMembers();
    expect(await codeOf(updateMember(m.id, { name: "IT Member", planCode: "FLEX_10", active: true }, "it"))).toBe("OK");
    expect(await hotDeskMembers()).toBe(before - 1);
    expect(await codeOf(updateMember("missing", { name: "IT X", planCode: "HOT_DESK" }, "it"))).toBe("NOT_FOUND");
  });
  it("reads prices from the plans, validates plan edits and reports numbers", async () => {
    const p = await prices();
    expect(p).toMatchObject({ dayPass: 2500, flexPack: 19000, flexDays: 10, hotDesk: 22900, dedicated: 34900 });
    const plan = await db.plan.findUniqueOrThrow({ where: { code: "DEDICATED" } });
    expect(await codeOf(updatePlan(plan.id, { euros: 349, perksEn: "", perksNl: "a", perksFr: "a" }, "it"))).toBe("INVALID"); // perks needed in every language
    expect(await codeOf(updatePlan(plan.id, { euros: -1, perksEn: "a", perksNl: "a", perksFr: "a" }, "it"))).toBe("INVALID");
    expect(await codeOf(updatePlan(plan.id, { euros: 349, perksEn: "Your own desk\n24/7 access", perksNl: "Je eigen bureau\n24/7 toegang", perksFr: "Votre bureau\nAccès 24 h/24" }, "it"))).toBe("OK");
    expect((await db.plan.findUniqueOrThrow({ where: { id: plan.id } })).perksEn).toEqual(["Your own desk", "24/7 access"]);
    expect((await stats()).members).toBeGreaterThan(0);
  });
});
