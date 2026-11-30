import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "../../dictionaries";
import { passStatusAction } from "../actions";
import { AutoRefresh } from "@/components/AutoRefresh";
import { Flash } from "@/components/Flash";
import { todayIn } from "@/lib/common";
import { db } from "@/lib/db";
import { hotDeskMembers, passesLeft } from "@/lib/cowork";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function Passes({ params, searchParams }: PageProps<"/[lang]/admin/passes">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  await requireUser(lang, ["OWNER", "STAFF"]);
  const sp = await searchParams;
  const d = await getDictionary(lang);
  const t = d.admin.ps;
  const today = todayIn(new Date());
  const [rows, today_, hot] = await Promise.all([
    db.dayPass.findMany({ where: { day: { gte: today } }, orderBy: [{ day: "asc" }, { passNo: "asc" }], take: 80 }),
    passesLeft(today),
    hotDeskMembers(),
  ]);
  const day = (x: Date) => new Intl.DateTimeFormat(`${lang}-BE`, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(x);
  return (
    <div>
      <AutoRefresh seconds={20} />
      <h1 className="text-4xl md:text-5xl">{t.title}</h1>
      <p className="mt-2 text-muted" data-testid="capacity-today">{t.capacity.replace("{booked}", String(today_.booked)).replace("{capacity}", String(today_.capacity)).replace("{hot}", String(hot))}</p>
      <Flash sp={sp} errors={d.admin.errors} ok={d.admin.done} />
      <ul className="mt-6 grid gap-3" data-testid="passes">
        {rows.map((r) => (
          <li key={r.id} className="card flex flex-wrap items-center justify-between gap-3 !p-3" data-testid="pass-row" data-no={r.passNo} data-status={r.status} data-name={r.name}>
            <div><span className="font-mono font-bold">#{r.passNo}</span> · <strong>{r.name}</strong> <span className="text-muted">{r.email}</span><br /><span className="text-sm">{t.day}: {day(r.day)}</span></div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="chip">{d.ps.status[r.status]}{r.lateCancel ? ` (${d.ps.late})` : ""}</span>
              {r.status === "BOOKED" && (["USED", "NO_SHOW"] as const).map((to) => (
                <form key={to} action={passStatusAction.bind(null, lang, r.id)}><input type="hidden" name="to" value={to} /><button className="btn btn-ghost !min-h-[34px] !px-3 !text-xs" data-testid={`to-${to}`}>{to === "USED" ? t.used : t.noshow}</button></form>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
