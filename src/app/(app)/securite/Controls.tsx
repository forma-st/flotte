"use client";
import { useActionState, useState, useTransition } from "react";
import { disableTotp, regenerateRecovery, revokeAll, type TotpState } from "@/app/deux-facteurs/actions";
import { RecoveryCodes } from "@/components/TotpSetup";

export function DisableTotpForm() {
  const [state, run, pending] = useActionState(disableTotp, null);
  const [open, setOpen] = useState(false);
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="btn-secondary">Désactiver</button>;
  return (
    <form action={run} className="space-y-2">
      <input name="password" type="password" required placeholder="Votre mot de passe" autoComplete="current-password" className="input" />
      {state?.error && <p className="text-sm text-brand-600">{state.error}</p>}
      <div className="flex gap-2">
        <button className="btn-danger" disabled={pending}>{pending ? "…" : "Confirmer la désactivation"}</button>
        <button type="button" onClick={() => setOpen(false)} className="btn-secondary">Annuler</button>
      </div>
    </form>
  );
}

export function RegenerateCodes() {
  const [state, setState] = useState<TotpState>(null);
  const [pending, start] = useTransition();
  if (state?.codes) return <RecoveryCodes codes={state.codes} />;
  return (
    <div className="space-y-1">
      <button type="button" disabled={pending} onClick={() => start(async () => setState(await regenerateRecovery()))} className="btn-secondary">
        {pending ? "…" : "Générer de nouveaux codes de secours"}
      </button>
      {state?.error && <p className="text-sm text-brand-600">{state.error}</p>}
    </div>
  );
}

export function RevokeAllButton() {
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" disabled={pending} onClick={() => start(async () => { await revokeAll(); setDone(true); })} className="btn-secondary">
        {pending ? "…" : "Déconnecter tous mes autres appareils"}
      </button>
      {done && <span className="text-sm text-emerald-700">✓ Les autres appareils ont été déconnectés.</span>}
    </div>
  );
}
