import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "./dictionaries";
import { activePlans } from "@/lib/cowork";
import { alternates, formatPrice } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  const d = await getDictionary(lang);
  return { title: { absolute: d.meta.homeTitle }, description: d.meta.homeDesc, alternates: alternates(lang), openGraph: { title: d.meta.homeTitle, description: d.meta.homeDesc } };
}

export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const d = await getDictionary(lang);
  const h = d.home;
  const plans = await activePlans();
  const ld = { "@context": "https://schema.org", "@type": "LocalBusiness", name: "Werkplek Coworking (demo)", description: d.meta.homeDesc, areaServed: "Ghent", openingHours: "Mo-Fr 09:00-18:00" };
  return (
    <div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      <section className="hero-desks">
        <div className="mx-auto max-w-6xl px-4 py-16 md:py-24">
          <p className="eyebrow">{h.kicker}</p>
          <h1 className="mt-3 max-w-3xl text-5xl md:text-7xl">{h.title}</h1>
          <p className="mt-6 max-w-xl text-lg text-white/85">{h.lead}</p>
          <div className="mt-8 flex flex-wrap gap-4">
            <Link href={`/${lang}/plans#calc`} className="btn btn-accent" data-testid="cta-plans">{h.cta}</Link>
            <Link href={`/${lang}/tour`} className="btn btn-ghost !border-white !text-white">{h.ctaTour}</Link>
          </div>
        </div>
      </section>
      <section className="mx-auto mt-14 max-w-6xl px-4" aria-labelledby="pl">
        <h2 id="pl" className="text-4xl">{h.plansTitle}</h2>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {plans.map((p) => (
            <li key={p.id} className="card" data-testid="plan">
              <h3 className="text-xl">{d.plan[p.code as "DAY_PASS"]}</h3>
              <p className="price mt-3">{formatPrice(p.priceCents, lang)}</p>
              <p className="text-sm text-muted">{p.code === "DAY_PASS" ? d.pl.perDay : p.code === "FLEX_10" ? d.pl.perPack.replace("{n}", String(p.packDays)) : d.pl.perMonth}</p>
            </li>
          ))}
        </ul>
      </section>
      <section className="mx-auto my-14 max-w-6xl px-4" aria-labelledby="why">
        <h2 id="why" className="sr-only">{h.title}</h2>
        <ul className="grid gap-4 md:grid-cols-3">{([["why1", "why1d"], ["why2", "why2d"], ["why3", "why3d"]] as const).map(([t, x]) => <li key={t} className="card"><h3 className="text-xl">{h[t]}</h3><p className="mt-2 text-sm text-muted">{h[x]}</p></li>)}</ul>
      </section>
    </div>
  );
}
