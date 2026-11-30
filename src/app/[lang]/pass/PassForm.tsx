"use client";

import { useActionState } from "react";
import { passAction, type PassState } from "./actions";

type D = Record<string, string>;

export function PassForm({ lang, t, errors, date }: { lang: string; t: D; errors: D; date: string }) {
  const [state, action, pending] = useActionState<PassState, FormData>(passAction.bind(null, lang), null);
  const msg = state?.error ? (errors[state.error] ?? errors.generic) : null;
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="date" value={date} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="label" htmlFor="name">{t.name}</label><input id="name" name="name" autoComplete="name" className="field" required minLength={2} maxLength={80} /></div>
        <div><label className="label" htmlFor="email">{t.email}</label><input id="email" name="email" type="email" autoComplete="email" className="field" required maxLength={120} /></div>
      </div>
      <div className="hp" aria-hidden><label htmlFor="website">{t.hp}</label><input id="website" name="website" tabIndex={-1} autoComplete="off" /></div>
      {msg && <p className="err" role="alert" data-testid="pass-error">{msg}</p>}
      <p className="text-xs text-muted">{t.privacy}</p>
      <button className="btn w-fit" disabled={pending} data-testid="pass-submit">{t.submit}</button>
    </form>
  );
}
