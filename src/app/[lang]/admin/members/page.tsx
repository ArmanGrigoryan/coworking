import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "../../dictionaries";
import { createMemberAction, updateMemberAction } from "../actions";
import { Flash } from "@/components/Flash";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

const PLANS = ["FLEX_10", "HOT_DESK", "DEDICATED"] as const;

export default async function Members({ params, searchParams }: PageProps<"/[lang]/admin/members">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  await requireUser(lang, ["OWNER"]);
  const sp = await searchParams;
  const d = await getDictionary(lang);
  const t = d.admin.mb;
  const list = await db.member.findMany({ orderBy: [{ active: "desc" }, { since: "desc" }], take: 80 });
  return (
    <div>
      <h1 className="text-4xl md:text-5xl">{t.title}</h1>
      <p className="mt-2 text-muted">{t.note}</p>
      <Flash sp={sp} errors={d.admin.errors} ok={d.admin.done} />
      <form action={createMemberAction.bind(null, lang)} className="card mt-6 grid gap-3 md:grid-cols-4" aria-labelledby="newmb">
        <h2 id="newmb" className="text-2xl md:col-span-4">{t.new}</h2>
        <div><label className="label" htmlFor="newmb-name">{t.name}</label><input id="newmb-name" name="name" className="field" required minLength={2} maxLength={80} /></div>
        <div><label className="label" htmlFor="newmb-email">{t.email}</label><input id="newmb-email" name="email" type="email" className="field" required maxLength={120} /></div>
        <div><label className="label" htmlFor="newmb-plan">{t.plan}</label><select id="newmb-plan" name="planCode" className="field" defaultValue="HOT_DESK">{PLANS.map((p) => <option key={p} value={p}>{d.plan[p]}</option>)}</select></div>
        <button className="btn w-fit self-end" data-testid="newmb-submit">{d.admin.create}</button>
      </form>
      <ul className="mt-6 grid gap-2">
        {list.map((m) => (
          <li key={m.id} className="card !p-3" data-testid="member-row" data-name={m.name} data-plan={m.planCode}>
            <form action={updateMemberAction.bind(null, lang, m.id)} className="grid items-end gap-3 md:grid-cols-[1fr_1fr_auto_auto]">
              <div><label className="label" htmlFor={`n-${m.id}`}>{t.name}</label><input id={`n-${m.id}`} name="name" className="field !min-h-[40px]" required minLength={2} maxLength={80} defaultValue={m.name} /><span className="text-xs text-muted">{m.email}</span></div>
              <div><label className="label" htmlFor={`p-${m.id}`}>{t.plan}</label><select id={`p-${m.id}`} name="planCode" className="field !min-h-[40px]" defaultValue={m.planCode}>{PLANS.map((p) => <option key={p} value={p}>{d.plan[p]}</option>)}</select></div>
              <label className="flex items-center gap-2 pb-2 font-bold"><input id={`a-${m.id}`} type="checkbox" name="active" defaultChecked={m.active} /> {t.active}</label>
              <button className="btn btn-ghost" data-testid="member-save">{d.admin.save}</button>
            </form>
          </li>
        ))}
      </ul>
    </div>
  );
}
