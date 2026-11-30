import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "../dictionaries";
import { AutoRefresh } from "@/components/AutoRefresh";
import { stats } from "@/lib/cowork";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function Dashboard({ params, searchParams }: PageProps<"/[lang]/admin">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  await requireUser(lang);
  const sp = await searchParams;
  const d = await getDictionary(lang);
  const t = d.admin.dashboard;
  const s = await stats();
  const cards: [string, number, string][] = [
    [t.tours, s.tours, "stat-tours"], [t.today, s.passes.booked, "stat-today"], [t.left, s.passes.left, "stat-left"], [t.hot, s.hot, "stat-hot"], [t.members, s.members, "stat-members"],
  ];
  return (
    <div>
      <AutoRefresh seconds={20} />
      <h1 className="text-4xl md:text-5xl">{t.title}</h1>
      {sp.forbidden && <p className="err mt-3" role="alert">{d.admin.forbidden}</p>}
      <dl className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map(([label, value, id]) => <div key={id} className="card !p-4"><dt className="text-xs font-bold uppercase tracking-wider text-muted">{label}</dt><dd className="big-num mt-1" data-testid={id}>{value}</dd></div>)}
      </dl>
    </div>
  );
}
