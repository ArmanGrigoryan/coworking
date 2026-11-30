import { describe, expect, it } from "vitest";
import { parseDay } from "./common";
import { breakEvenDays, canClose, isTourSlot, monthlyCosts, passBookable, passCancel, passCapacity, recommend, tourSlots, validDays, type Prices } from "./rules";

const d = (s: string) => parseDay(s)!;
const prices: Prices = { dayPass: 2500, flexPack: 19000, flexDays: 10, hotDesk: 22900, dedicated: 34900 };
const labels = (s: { label: string }[]) => s.map((x) => x.label);

describe("plans", () => {
  it("computes the monthly cost of every plan", () => {
    expect(monthlyCosts(3, prices)).toEqual({ DAY_PASS: 7500, FLEX_10: 6333, HOT_DESK: 22900, DEDICATED: 34900 }); // 9 days in 3 months -> 1 pack
    expect(monthlyCosts(4, prices).FLEX_10).toBe(12667); // 12 days in 3 months -> 2 packs: 380 / 3
    expect(monthlyCosts(10, prices)).toMatchObject({ DAY_PASS: 25000, FLEX_10: 19000 }); // 30 days -> 3 packs: 570 / 3
    expect(monthlyCosts(0, prices)).toEqual({ DAY_PASS: 0, FLEX_10: 0, HOT_DESK: 0, DEDICATED: 0 });
  });
  it("recommends the cheapest plan, the more flexible one on a tie", () => {
    expect(recommend(1, prices).plan).toBe("DAY_PASS"); // 25 vs 63.33
    expect(recommend(3, prices).plan).toBe("FLEX_10"); // 75 vs 63.33
    expect(recommend(8, prices).plan).toBe("FLEX_10"); // 200 vs 24 days -> 3 packs 570/3 = 190
    expect(recommend(12, prices).plan).toBe("HOT_DESK"); // 36 days -> 4 packs = 253.33 vs 229
    expect(recommend(22, prices)).toMatchObject({ plan: "HOT_DESK", costCents: 22900, ownDeskHint: true });
    expect(recommend(17, prices).ownDeskHint).toBe(false);
    expect(recommend(18, prices).ownDeskHint).toBe(true);
    const tie = recommend(1, { dayPass: 6333, flexPack: 19000, flexDays: 10, hotDesk: 22900, dedicated: 34900 });
    expect(tie.plan).toBe("DAY_PASS"); // 63.33 = 63.33: the day pass
  });
  it("finds the break-even point and checks the input", () => {
    expect(breakEvenDays(22900, 2500)).toBe(10); // 9.16 days
    expect(breakEvenDays(5000, 2500)).toBe(2);
    expect([validDays(1), validDays(23), validDays(0), validDays(24), validDays(2.5)]).toEqual([true, true, false, false, false]);
  });
});

describe("desks and day passes", () => {
  it("leaves the shared desks minus the expected presence of hot desk members", () => {
    expect(passCapacity(0)).toBe(40);
    expect(passCapacity(20)).toBe(28); // 12 desks expected
    expect(passCapacity(21)).toBe(27); // 12.6 -> 13
    expect(passCapacity(63)).toBe(2); // 37.8 -> 38
    expect(passCapacity(100)).toBe(0); // never negative
    expect(passCapacity(10, 10)).toBe(4);
  });
  it("books Monday to Friday up to 30 days ahead; today only before 09:00", () => {
    const monMorning = new Date("2040-03-19T07:30:00Z"); // Monday 08:30 CET
    const monNoon = new Date("2040-03-19T11:00:00Z"); // Monday 12:00
    expect(passBookable(d("2040-03-19"), monMorning)).toBe(true); // today, before 09:00
    expect(passBookable(d("2040-03-19"), monNoon)).toBe(false);
    expect(passBookable(d("2040-03-20"), monNoon)).toBe(true);
    expect(passBookable(d("2040-03-23"), monNoon)).toBe(true); // Friday
    expect(passBookable(d("2040-03-24"), monNoon)).toBe(false); // Saturday
    expect(passBookable(d("2040-03-25"), monNoon)).toBe(false); // Sunday
    expect(passBookable(d("2040-04-18"), monNoon)).toBe(true); // 30 days (a Wednesday)
    expect(passBookable(d("2040-04-19"), monNoon)).toBe(false);
    expect(passBookable(d("2040-03-18"), monNoon)).toBe(false); // the past
  });
  it("is free to cancel until 18:00 the day before, late until 09:00, then closed", () => {
    const day = d("2040-03-21"); // Wednesday; cutoff Tuesday 18:00 CET = 17:00Z; opens 09:00 CET = 08:00Z
    expect(passCancel(day, new Date("2040-03-20T17:00:00Z"))).toEqual({ allowed: true, late: false });
    expect(passCancel(day, new Date("2040-03-20T17:00:01Z"))).toEqual({ allowed: true, late: true });
    expect(passCancel(day, new Date("2040-03-21T07:59:59Z"))).toEqual({ allowed: true, late: true });
    expect(passCancel(day, new Date("2040-03-21T08:00:00Z"))).toEqual({ allowed: false, late: false });
    expect(passCancel(d("2040-03-26"), new Date("2040-03-25T15:59:59Z"))).toEqual({ allowed: true, late: false }); // Monday: the day before is the Sunday (CEST: 18:00 = 16:00Z)
    expect(passCancel(d("2040-03-26"), new Date("2040-03-25T16:00:01Z"))).toEqual({ allowed: true, late: true });
  });
});

describe("tours", () => {
  const now = new Date("2040-03-15T10:00:00Z"); // Thursday 11:00 CET
  it("offers hourly tours from 10:00 to 15:00 on weekdays", () => {
    expect(labels(tourSlots("2040-03-20", [], now))).toEqual(["10:00", "11:00", "12:00", "13:00", "14:00", "15:00"]); // Tuesday
    expect(tourSlots("2040-03-24", [], now)).toEqual([]); // Saturday
    expect(tourSlots("nonsense", [], now)).toEqual([]);
  });
  it("needs 24 hours notice, at most 14 days, and hides taken tours", () => {
    expect(labels(tourSlots("2040-03-16", [], now))).toEqual(["11:00", "12:00", "13:00", "14:00", "15:00"]); // tomorrow: 10:00 is less than 24 h away, 11:00 exactly 24 h
    expect(tourSlots("2040-04-01", [], now)).toEqual([]); // Sunday 17 days ahead
    expect(tourSlots("2040-04-02", [], now)).toEqual([]); // 18 days ahead
    expect(labels(tourSlots("2040-03-29", [], now))).toEqual(["10:00", "11:00", "12:00"]); // 14 days ahead (a Thursday): only up to 12:00 CEST (10:00Z) is within 14 days
    const taken = [new Date("2040-03-20T10:00:00Z")]; // 11:00 CET
    expect(labels(tourSlots("2040-03-20", taken, now))).not.toContain("11:00");
    expect(isTourSlot(new Date("2040-03-20T09:00:00Z"), now)).toBe(true); // 10:00
    expect(isTourSlot(new Date("2040-03-20T09:30:00Z"), now)).toBe(false); // off the hour
    expect(isTourSlot(new Date("2040-03-20T16:00:00Z"), now)).toBe(false); // 17:00
  });
  it("lets a booked tour or pass end in exactly one other state", () => {
    expect(canClose("BOOKED", "DONE")).toBe(true);
    expect(canClose("BOOKED", "USED")).toBe(true);
    expect(canClose("BOOKED", "CANCELLED")).toBe(true);
    expect(canClose("BOOKED", "BOOKED")).toBe(false);
    expect(canClose("DONE", "NO_SHOW")).toBe(false);
    expect(canClose("BOOKED", "WHATEVER")).toBe(false);
  });
});
