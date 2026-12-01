"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { LOG_KINDS } from "@/lib/fleet";

type Res = { error?: string; ok?: string } | null;

/** Saisie d'un relevé km ou d'une intervention (pensé pour le téléphone). */
export function VehicleLogForm({ action, currentKm, quick }: { action: (s: Res, f: FormData) => Promise<Res>; currentKm: number; quick?: boolean }) {
  const [state, run, pending] = useActionState(action, null);
  const [kind, setKind] = useState("KM");
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok) { form.current?.reset(); setKind("KM"); } }, [state]);
  const today = new Date().toISOString().slice(0, 10);
  return (
    <form ref={form} action={run} className="space-y-3">
      {!quick && (
        <div className="flex flex-wrap gap-1.5">
          {LOG_KINDS.map((k) => (
            <label key={k.id} className={`cursor-pointer rounded-full border px-3 py-1 text-xs ${kind === k.id ? "border-link-500 bg-link-100/50 font-medium" : "border-slate-200"}`}>
              <input type="radio" name="kind" value={k.id} checked={kind === k.id} onChange={() => setKind(k.id)} className="sr-only" /> {k.icon} {k.label}
            </label>
          ))}
        </div>
      )}
      {quick && <input type="hidden" name="kind" value="KM" />}
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block"><span className="label">Date</span><input type="date" name="date" defaultValue={today} className="input" /></label>
        <label className="block"><span className="label">Kilométrage{kind === "KM" ? " *" : ""}</span><input name="km" inputMode="numeric" placeholder={`${currentKm}`} required={kind === "KM"} className="input" /></label>
        {kind !== "KM" && <label className="block"><span className="label">Coût TTC (€)</span><input name="cost" inputMode="decimal" className="input" /></label>}
      </div>
      {kind !== "KM" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block"><span className="label">Garage / prestataire</span><input name="garage" className="input" /></label>
          <label className="block"><span className="label">Détail</span><input name="description" placeholder="Vidange, plaquettes AV…" className="input" /></label>
        </div>
      )}
      {kind === "REVISION" && (
        <div className="grid gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-2">
          <label className="block"><span className="label">Prochaine révision à (km)</span><input name="nextServiceKm" inputMode="numeric" placeholder="calculé si vide" className="input" /></label>
          <label className="block"><span className="label">Prochaine révision (date)</span><input type="date" name="nextServiceDate" className="input" /></label>
        </div>
      )}
      {kind === "CT" && (
        <label className="block rounded-lg bg-slate-50 p-3"><span className="label">Prochain contrôle technique</span><input type="date" name="nextCtDate" className="input" /><span className="text-xs text-slate-500">Si vide : dans 2 ans.</span></label>
      )}
      <div className="flex items-center gap-3">
        <button className="btn-primary" disabled={pending}>{pending ? "…" : kind === "KM" ? "Enregistrer le relevé" : "Enregistrer l'intervention"}</button>
        {state?.ok && <span className="text-sm text-emerald-700">✓ {state.ok}</span>}
        {state?.error && <span className="text-sm text-brand-600">{state.error}</span>}
      </div>
    </form>
  );
}
