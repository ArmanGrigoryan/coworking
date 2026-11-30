"use server";

import { STAFF, on, run, str } from "@/lib/admin-run";
import { closePass, closeTour, createMember, updateMember, updatePlan } from "@/lib/cowork";
import { AppError } from "@/lib/svc";

export async function tourStatusAction(lang: string, id: string, fd: FormData) {
  const to = str(fd, "to");
  await run(lang, "/tours", STAFF, (a) => (to === "DONE" || to === "NO_SHOW" || to === "CANCELLED" ? closeTour(id, to, a) : Promise.reject(new AppError("INVALID"))));
}
export async function passStatusAction(lang: string, id: string, fd: FormData) {
  const to = str(fd, "to");
  await run(lang, "/passes", STAFF, (a) => (to === "USED" || to === "NO_SHOW" ? closePass(id, to, a) : Promise.reject(new AppError("INVALID"))));
}

export async function createMemberAction(lang: string, fd: FormData) {
  await run(lang, "/members", ["OWNER"], (a) => createMember({ name: str(fd, "name"), email: str(fd, "email"), planCode: str(fd, "planCode"), active: true }, a));
}
export async function updateMemberAction(lang: string, id: string, fd: FormData) {
  await run(lang, "/members", ["OWNER"], (a) => updateMember(id, { name: str(fd, "name"), planCode: str(fd, "planCode"), active: on(fd, "active") }, a));
}
export async function updatePlanAction(lang: string, id: string, fd: FormData) {
  await run(lang, "/plans", ["OWNER"], (a) => updatePlan(id, { euros: str(fd, "euros"), perksEn: str(fd, "perksEn"), perksNl: str(fd, "perksNl"), perksFr: str(fd, "perksFr"), active: on(fd, "active") }, a));
}
