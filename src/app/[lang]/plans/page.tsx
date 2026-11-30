import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "../dictionaries";
import { Recommender } from "./Recommender";
import { activePlans, prices } from "@/lib/cowork";
import { alternates, formatPrice, pick } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/plans">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  const d = await getDictionary(lang);
  return { title: d.meta.plansTitle, description: d.meta.plansDesc, alternates: alternates(lang, "/plans") };
}

export default async function Plans({ params }: PageProps<"/[lang]/plans">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const d = await getDictionary(lang);
  const t = d.pl;
  const [plans, p] = await Promise.all([activePlans(), prices()]);
  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <h1 className="text-4xl md:text-5xl">{t.title}</h1>
      <p className="mt-3 text-lg text-muted">{t.lead}</p>
      <ul className="mt-8 grid gap-4 md:grid-cols-2">
        {plans.map((x) => (
          <li key={x.id} className="card" data-testid="plan" data-code={x.code}>
            <h2 className="text-2xl">{d.plan[x.code as "DAY_PASS"]}</h2>
            <p className="price mt-2" data-testid="plan-price">{formatPrice(x.priceCents, lang)}</p>
            <p className="text-sm text-muted">{x.code === "DAY_PASS" ? t.perDay : x.code === "FLEX_10" ? t.perPack.replace("{n}", String(x.packDays)) : t.perMonth}</p>
            <ul className="mt-3 grid gap-1 text-sm">{(pick(x, "perks", lang) as unknown as string[]).map((perk) => <li key={perk}>✓ {perk}</li>)}</ul>
          </li>
        ))}
      </ul>
      <section id="calc" className="rec mt-12" aria-labelledby="calc-h">
        <h2 id="calc-h" className="text-3xl">{t.calcTitle}</h2>
        <div className="mt-4"><Recommender lang={lang} t={t} plan={d.plan} prices={p} /></div>
      </section>
    </div>
  );
}
