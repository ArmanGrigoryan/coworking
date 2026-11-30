"use client";

import { useActionState } from "react";
import { tourAction, type TourState } from "./actions";

type D = Record<string, string>;

export function TourForm({ lang, t, errors, slots }: { lang: string; t: D; errors: D; slots: { iso: string; label: string }[] }) {
  const [state, action, pending] = useActionState<TourState, FormData>(tourAction.bind(null, lang), null);
  const msg = state?.error ? (errors[state.error] ?? errors.generic) : null;
  return (
    <form action={action} className="grid gap-4">
      <fieldset><legend className="label">{t.pick}</legend>
        <div className="flex flex-wrap gap-3" data-testid="tour-slots">
          {slots.map((s, i) => <label key={s.iso} className="slot px-4"><input type="radio" name="start" value={s.iso} required defaultChecked={i === 0} className="sr-only" data-testid="tour-slot" />{s.label}</label>)}
        </div></fieldset>
      <div><label className="label" htmlFor="name">{t.name}</label><input id="name" name="name" autoComplete="name" className="field" required minLength={2} maxLength={80} /></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="label" htmlFor="email">{t.email}</label><input id="email" name="email" type="email" autoComplete="email" className="field" required maxLength={120} /></div>
        <div><label className="label" htmlFor="phone">{t.phone}</label><input id="phone" name="phone" type="tel" autoComplete="tel" className="field" required maxLength={20} /></div>
      </div>
      <div className="hp" aria-hidden><label htmlFor="website">{t.hp}</label><input id="website" name="website" tabIndex={-1} autoComplete="off" /></div>
      {msg && <p className="err" role="alert" data-testid="tour-error">{msg}</p>}
      <p className="text-xs text-muted">{t.privacy}</p>
      <button className="btn w-fit" disabled={pending} data-testid="tour-submit">{t.submit}</button>
    </form>
  );
}
