"use server";

import { redirect } from "next/navigation";
import { bookPass } from "@/lib/cowork";
import { asLocale } from "@/lib/common";
import { AppError } from "@/lib/svc";

export type PassState = { error?: string } | null;

export async function passAction(lang: string, _prev: PassState, fd: FormData): Promise<PassState> {
  const s = (k: string) => String(fd.get(k) ?? "").trim();
  const l = asLocale(lang);
  let token: string;
  try {
    token = (await bookPass({ name: s("name"), email: s("email"), date: s("date"), locale: l, website: s("website") })).token;
  } catch (e) {
    if (e instanceof AppError) return { error: e.code };
    throw e;
  }
  redirect(`/${l}/pass/${token}?new=1`);
}
