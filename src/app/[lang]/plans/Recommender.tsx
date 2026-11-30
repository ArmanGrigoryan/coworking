"use client";

import { useState } from "react";
import { breakEvenDays, monthlyCosts, recommend, validDays, type PlanCode, type Prices } from "@/lib/rules";

type D = Record<string, string>;

/** The cheapest plan for the days a month, with every plan's monthly cost and the break-even point (same rules as the server). */
export function Recommender({ lang, t, plan, prices }: { lang: string; t: D; plan: D; prices: Prices }) {
  const [days, setDays] = useState("6");
  const n = Number(days);
  const ok = days !== "" && validDays(n);
  const money = (c: number) => new Intl.NumberFormat(`${lang}-BE`, { style: "currency", currency: "EUR", minimumFractionDigits: c % 100 === 0 ? 0 : 2 }).format(c / 100);
  const r = ok ? recommend(n, prices) : null;
  const costs = ok ? monthlyCosts(n, prices) : null;
  return (
    <div className="grid gap-4">
      <div><label className="label" htmlFor="rec-days">{t.days}</label>
        <input id="rec-days" type="number" min={1} max={23} step={1} inputMode="numeric" className="field max-w-[8rem]" value={days} onChange={(e) => setDays(e.target.value)} data-testid="rec-days" /></div>
      <div aria-live="polite">
        {r && costs ? (
          <>
            <p className="text-2xl font-black" data-testid="rec-best" data-plan={r.plan}>{t.best.replace("{plan}", plan[r.plan]).replace("{cost}", money(r.costCents))}</p>
            <ul className="mt-3 grid gap-1" data-testid="rec-list">
              {(["DAY_PASS", "FLEX_10", "HOT_DESK", "DEDICATED"] as PlanCode[]).map((c) => <li key={c} data-code={c} className={c === r.plan ? "font-bold" : ""}>{t.row.replace("{plan}", plan[c]).replace("{cost}", money(costs[c]))}</li>)}
            </ul>
            <p className="mt-3 text-sm" data-testid="rec-breakeven">{t.breakEven.replace("{n}", String(breakEvenDays(prices.hotDesk, prices.dayPass)))}</p>
            {r.ownDeskHint && <p className="mt-1 text-sm font-bold" data-testid="rec-owndesk">{t.ownDesk}</p>}
            <p className="mt-2 text-xs text-muted">{t.flexNote}</p>
          </>
        ) : <p className="err" data-testid="rec-invalid">{t.invalid}</p>}
      </div>
    </div>
  );
}
