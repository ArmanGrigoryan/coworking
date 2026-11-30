import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "../dictionaries";
import { TourForm } from "./TourForm";
import { addDays, dayString, parseDay, todayIn } from "@/lib/common";
import { freeTourSlots } from "@/lib/cowork";
import { TOUR_MAX_DAYS } from "@/lib/rules";
import { alternates } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/tour">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  const d = await getDictionary(lang);
  return { title: d.meta.tourTitle, description: d.meta.tourDesc, alternates: alternates(lang, "/tour") };
}

export default async function Tour({ params, searchParams }: PageProps<"/[lang]/tour">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const sp = await searchParams;
  const d = await getDictionary(lang);
  const t = d.tour;
  const now = new Date();
  const today = todayIn(now);
  const day = typeof sp.d === "string" && parseDay(sp.d) ? sp.d : null;
  const slots = day ? await freeTourSlots(day, now) : [];
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-4xl md:text-5xl">{t.title}</h1>
      <p className="mt-3 text-lg text-muted">{t.lead}</p>
      <form method="get" className="mt-6 flex flex-wrap items-end gap-3">
        <div><label className="label" htmlFor="d">{t.day}</label><input id="d" name="d" type="date" className="field" min={dayString(addDays(today, 1))} max={dayString(addDays(today, TOUR_MAX_DAYS))} defaultValue={day ?? undefined} required data-testid="tour-day" /></div>
        <button className="btn btn-ghost" data-testid="tour-show">{t.show}</button>
      </form>
      <p className="mt-2 text-sm text-muted">{t.rule}</p>
      {day && (slots.length === 0 ? <p className="mt-6 text-muted" data-testid="tour-none">{t.none}</p> : (
        <div className="mt-6"><TourForm lang={lang} t={t} errors={d.tourerr} slots={slots.map((s) => ({ iso: s.start.toISOString(), label: s.label }))} /></div>
      ))}
    </div>
  );
}
