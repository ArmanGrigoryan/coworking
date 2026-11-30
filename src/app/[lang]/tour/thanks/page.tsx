import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "../../dictionaries";
import { formatWhen } from "@/lib/site";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function Thanks({ params, searchParams }: PageProps<"/[lang]/tour/thanks">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const { w } = await searchParams;
  const when = new Date(String(Array.isArray(w) ? w[0] : w ?? ""));
  if (Number.isNaN(when.getTime())) notFound();
  const d = await getDictionary(lang);
  return (
    <div className="mx-auto max-w-2xl px-4 py-16 text-center">
      <h1 className="text-4xl md:text-5xl">{d.tour.thanksTitle}</h1>
      <p className="mt-4 text-lg" data-testid="thanks-text">{d.tour.thanksText.replace("{when}", formatWhen(when, lang))}</p>
      <Link href={`/${lang}`} className="btn mt-8">{d.errors.home}</Link>
    </div>
  );
}
