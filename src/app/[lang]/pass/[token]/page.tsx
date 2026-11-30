import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "../../dictionaries";
import { cancelAction } from "./actions";
import { Flash } from "@/components/Flash";
import { passByToken } from "@/lib/cowork";
import { passCancel, type PassStatus } from "@/lib/rules";

export async function generateMetadata({ params }: PageProps<"/[lang]/pass/[token]">): Promise<Metadata> {
  const { lang } = await params;
  const title = hasLocale(lang) ? (await getDictionary(lang)).ps.title : "Werkplek";
  return { title, robots: { index: false, follow: false } };
}
export const dynamic = "force-dynamic";

export default async function PassPage({ params, searchParams }: PageProps<"/[lang]/pass/[token]">) {
  const { lang, token } = await params;
  if (!hasLocale(lang)) notFound();
  const pass = await passByToken(token);
  if (!pass) notFound();
  const sp = await searchParams;
  const d = await getDictionary(lang);
  const t = d.ps;
  const status = pass.status as PassStatus;
  const c = passCancel(pass.day, new Date());
  const day = new Intl.DateTimeFormat(`${lang}-BE`, { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(pass.day);
  const msg = sp.msg === "free" ? t.cancelledFree : sp.msg === "late" ? t.cancelledLate : undefined;
  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <p className="chip" data-testid="pass-no">#{pass.passNo}</p>
      <h1 className="mt-3 text-4xl md:text-5xl">{t.title}</h1>
      {sp.new && <p className="card mt-4 !bg-[#f3fbdc]" data-testid="new-note">{t.newNote}</p>}
      <Flash sp={sp} errors={d.pserr} ok="" extra={msg} />
      <p className="mt-5 text-2xl font-black" data-testid="pass-status" data-status={status}>{t.status[status]}{pass.lateCancel ? ` (${t.late})` : ""}</p>
      <p className="mt-1 text-lg" data-testid="pass-date">{t.day}: {day}</p>
      {status === "BOOKED" && c.allowed && (
        <>
          <p className="mt-4 font-bold" data-testid="now-cancel">{c.late ? t.nowLate : t.nowFree}</p>
          <form action={cancelAction.bind(null, lang, token)} className="mt-3"><button className="btn btn-ghost" data-testid="pass-cancel">{t.cancel}</button></form>
        </>
      )}
      <p className="mt-3 text-sm text-muted" data-testid="pass-policy">{t.policy}</p>
    </div>
  );
}
