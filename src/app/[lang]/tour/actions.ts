"use server";

import { redirect } from "next/navigation";
import { bookTour } from "@/lib/cowork";
import { asLocale } from "@/lib/common";
import { AppError } from "@/lib/svc";

export type TourState = { error?: string } | null;

export async function tourAction(lang: string, _prev: TourState, fd: FormData): Promise<TourState> {
  const s = (k: string) => String(fd.get(k) ?? "").trim();
  const l = asLocale(lang);
  let start: string;
  try {
    start = (await bookTour({ name: s("name"), email: s("email"), phone: s("phone"), start: s("start"), locale: l, website: s("website") })).start.toISOString();
  } catch (e) {
    if (e instanceof AppError) return { error: e.code };
    throw e;
  }
  redirect(`/${l}/tour/thanks?w=${encodeURIComponent(start)}`);
}
