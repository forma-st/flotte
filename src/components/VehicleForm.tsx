"use client";
import { useActionState } from "react";
import type { Vehicle } from "@prisma/client";
import { FUELS, OWNERSHIPS } from "@/lib/fleet";

type Res = { error?: string; ok?: string } | null;
function L({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className="label">{label}</span>{children}</label>;
}

const d = (x: Date | null | undefined) => (x ? new Date(x).toISOString().slice(0, 10) : "");

export function VehicleForm({ action, v, users }: { action: (s: Res, f: FormData) => Promise<Res>; v?: Vehicle; users: { id: string; name: string }[] }) {
  const [state, run, pending] = useActionState(action, null);
  return (
    <form action={run} className="card space-y-6 p-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <L label="Immatriculation *"><input name="plate" required defaultValue={v?.plate} placeholder="AB-123-CD" className="input font-mono uppercase" /></L>
        <L label="Marque"><input name="brand" defaultValue={v?.brand ?? ""} placeholder="Renault" className="input" /></L>
        <L label="Modèle"><input name="model" defaultValue={v?.model ?? ""} placeholder="Kangoo" className="input" /></L>
        <L label="Année"><input name="year" inputMode="numeric" defaultValue={v?.year ?? ""} className="input" /></L>
        <L label="Énergie">
          <select name="fuel" defaultValue={v?.fuel ?? ""} className="input"><option value="">—</option>{FUELS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </L>
        <L label="Conducteur attitré">
          <select name="driverId" defaultValue={v?.driverId ?? ""} className="input"><option value="">Pool (non attribué)</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
        </L>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <L label="Kilométrage actuel"><input name="currentKm" inputMode="numeric" defaultValue={v?.currentKm ?? ""} className="input" /></L>
        <L label="Révision tous les (km)"><input name="serviceEveryKm" inputMode="numeric" defaultValue={v?.serviceEveryKm ?? ""} placeholder="20 000" className="input" /></L>
        <L label="Prochaine révision à (km)"><input name="nextServiceKm" inputMode="numeric" defaultValue={v?.nextServiceKm ?? ""} className="input" /></L>
        <L label="Prochaine révision (date)"><input type="date" name="nextServiceDate" defaultValue={d(v?.nextServiceDate)} className="input" /></L>
        <L label="Prochain contrôle technique"><input type="date" name="ctDate" defaultValue={d(v?.ctDate)} className="input" /></L>
        <L label="Échéance assurance"><input type="date" name="insuranceDate" defaultValue={d(v?.insuranceDate)} className="input" /></L>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <L label="N° de série (VIN)"><input name="vin" defaultValue={v?.vin ?? ""} className="input font-mono uppercase" /></L>
        <L label="Site / agence"><input name="site" defaultValue={v?.site ?? ""} placeholder="Méry-sur-Oise" className="input" /></L>
        <L label="Carte carburant"><input name="fuelCard" defaultValue={v?.fuelCard ?? ""} placeholder="N° ou fournisseur" className="input" /></L>
        <L label="Financement">
          <select name="ownership" defaultValue={v?.ownership ?? ""} className="input"><option value="">—</option>{OWNERSHIPS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </L>
        <L label="Loueur / organisme"><input name="leaseCompany" defaultValue={v?.leaseCompany ?? ""} className="input" /></L>
        <L label="Fin de contrat"><input type="date" name="leaseEndDate" defaultValue={d(v?.leaseEndDate)} className="input" /></L>
        <L label="Kilométrage contractuel"><input name="leaseKm" inputMode="numeric" defaultValue={v?.leaseKm ?? ""} placeholder="120 000" className="input" /></L>
      </div>
      <L label="Notes (badge télépéage, équipements, emplacement des papiers…)"><textarea name="notes" rows={3} defaultValue={v?.notes ?? ""} className="input" /></L>
      {state?.error && <p className="text-sm text-brand-600">{state.error}</p>}
      <button className="btn-primary" disabled={pending}>{pending ? "Enregistrement…" : v ? "Enregistrer" : "Ajouter le véhicule"}</button>
    </form>
  );
}
