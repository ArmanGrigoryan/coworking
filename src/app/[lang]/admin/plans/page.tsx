import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "../../dictionaries";
import { updatePlanAction } from "../actions";
import { Flash } from "@/components/Flash";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function AdminPlans({ params, searchParams }: PageProps<"/[lang]/admin/plans">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  await requireUser(lang, ["OWNER"]);
  const sp = await searchParams;
  const d = await getDictionary(lang);
  const t = d.admin.pn;
  const list = await db.plan.findMany({ orderBy: { position: "asc" } });
  return (
    <div>
      <h1 className="text-4xl md:text-5xl">{t.title}</h1>
      <Flash sp={sp} errors={d.admin.errors} ok={d.admin.done} />
      <ul className="mt-6 grid gap-4">
        {list.map((p) => (
          <li key={p.id} className="card" data-testid="plan-row" data-code={p.code}>
            <h2 className="text-2xl">{d.plan[p.code as "DAY_PASS"]}</h2>
            <form action={updatePlanAction.bind(null, lang, p.id)} className="mt-3 grid gap-3 md:grid-cols-3">
              <div><label className="label" htmlFor={`e-${p.id}`}>{t.euros}</label><input id={`e-${p.id}`} name="euros" type="number" min={0} max={5000} step="0.01" className="field" required defaultValue={p.priceCents / 100} /></div>
              {(["perksEn", "perksNl", "perksFr"] as const).map((k) => <div key={k}><label className="label" htmlFor={`${k}-${p.id}`}>{t[k]}</label><textarea id={`${k}-${p.id}`} name={k} className="field" required defaultValue={p[k].join("\n")} /></div>)}
              <label className="flex items-center gap-2 font-bold"><input id={`a-${p.id}`} type="checkbox" name="active" defaultChecked={p.active} /> {t.active}</label>
              <button className="btn btn-ghost w-fit" data-testid="plan-save">{d.admin.save}</button>
            </form>
          </li>
        ))}
      </ul>
    </div>
  );
}
