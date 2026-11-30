"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cancelPass } from "@/lib/cowork";
import { AppError } from "@/lib/svc";

/** Cancel from the private link; the server decides whether it counts as late. */
export async function cancelAction(lang: string, token: string) {
  let late = false;
  try {
    late = (await cancelPass(token)).late;
  } catch (e) {
    if (e instanceof AppError) redirect(`/${lang}/pass/${token}?err=${e.code}`);
    throw e;
  }
  revalidatePath(`/${lang}/pass/${token}`);
  redirect(`/${lang}/pass/${token}?msg=${late ? "late" : "free"}`);
}
