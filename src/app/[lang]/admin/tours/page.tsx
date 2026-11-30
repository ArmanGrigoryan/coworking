import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "../../dictionaries";
import { tourStatusAction } from "../actions";
import { AutoRefresh } from "@/components/AutoRefresh";
import { Flash } from "@/components/Flash";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { formatWhen } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function Tours({ params, searchParams }: PageProps<"/[lang]/admin/tours">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  await requireUser(lang, ["OWNER", "STAFF"]);
  const sp = await searchParams;
  const d = await getDictionary(lang);
  const t = d.admin.tr;
  const rows = await db.tour.findMany({ orderBy: [{ status: "asc" }, { start: "asc" }], take: 60 });
  return (
    <div>
      <AutoRefresh seconds={20} />
      <h1 className="text-4xl md:text-5xl">{t.title}</h1>
      <Flash sp={sp} errors={d.admin.errors} ok={d.admin.done} />
      <ul className="mt-6 grid gap-3" data-testid="tours">
        {rows.map((r) => (
          <li key={r.id} className="card flex flex-wrap items-center justify-between gap-3 !p-3" data-testid="tour-row" data-no={r.tourNo} data-status={r.status} data-name={r.name}>
            <div><span className="font-mono font-bold">#{r.tourNo}</span> · <strong>{r.name}</strong> <span className="text-muted">{r.email} · {r.phone}</span><br /><span className="text-sm">{formatWhen(r.start, lang)}</span></div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="chip">{t.status[r.status]}</span>
              {r.status === "BOOKED" && (["DONE", "NO_SHOW", "CANCELLED"] as const).map((to) => (
                <form key={to} action={tourStatusAction.bind(null, lang, r.id)}><input type="hidden" name="to" value={to} /><button className="btn btn-ghost !min-h-[34px] !px-3 !text-xs" data-testid={`to-${to}`}>{to === "DONE" ? t.done : to === "NO_SHOW" ? t.noshow : t.cancel}</button></form>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
