import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "../dictionaries";
import { PassForm } from "./PassForm";
import { addDays, dayString, parseDay, todayIn } from "@/lib/common";
import { passesLeft } from "@/lib/cowork";
import { passBookable } from "@/lib/rules";
import { alternates } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/pass">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  const d = await getDictionary(lang);
  return { title: d.meta.passTitle, description: d.meta.passDesc, alternates: alternates(lang, "/pass") };
}

export default async function Pass({ params, searchParams }: PageProps<"/[lang]/pass">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const sp = await searchParams;
  const d = await getDictionary(lang);
  const t = d.pass;
  const now = new Date();
  const today = todayIn(now);
  const dayStr = typeof sp.d === "string" ? sp.d : null;
  const day = dayStr ? parseDay(dayStr) : null;
  const ok = day ? passBookable(day, now) : false;
  const left = day && ok ? await passesLeft(day) : null;
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-4xl md:text-5xl">{t.title}</h1>
      <p className="mt-3 text-lg text-muted">{t.lead}</p>
      <form method="get" className="mt-6 flex flex-wrap items-end gap-3">
        <div><label className="label" htmlFor="d">{t.day}</label><input id="d" name="d" type="date" className="field" min={dayString(today)} max={dayString(addDays(today, 30))} defaultValue={dayStr ?? undefined} required data-testid="pass-day" /></div>
        <button className="btn btn-ghost" data-testid="pass-check">{t.check}</button>
      </form>
      <p className="mt-2 text-sm text-muted">{t.rule}</p>
      {day && !ok && <p className="err mt-4" data-testid="pass-bad">{d.passerr.BAD_DATE}</p>}
      {left && (
        <div className="mt-6">
          <p className="text-2xl font-black" data-testid="pass-left" data-left={left.left}>{left.left > 0 ? t.left.replace("{n}", String(left.left)).replace("{total}", String(left.capacity)) : t.full}</p>
          <div className="meter mt-2" role="img" aria-label={`${left.left}/${left.capacity}`}><span style={{ width: `${left.capacity ? (100 * left.left) / left.capacity : 0}%` }} /></div>
          {left.left > 0 && <div className="mt-6"><PassForm lang={lang} t={t} errors={d.passerr} date={dayStr!} /></div>}
        </div>
      )}
    </div>
  );
}
