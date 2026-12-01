import Link from "next/link";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { pagePerm } from "@/lib/permissions";
import { LOG_KINDS, logKind } from "@/lib/fleet";
import { costLogs, periodRange } from "@/lib/costs";
import { eur } from "@/lib/format";
import { CostsByKind, MonthlyCosts } from "@/components/CostCharts";
import { Plate } from "@/components/Plate";
import { Card, Empty, PageHeader } from "@/components/ui";

export const metadata = { title: "Dépenses" };
const nb = (n: number) => new Intl.NumberFormat("fr-FR").format(n);
const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

export default async function Costs({ searchParams }: { searchParams: Promise<{ periode?: string; vehicule?: string }> }) {
  await pagePerm(await requireStaff(), "canManageFleet");
  const sp = await searchParams;
  const range = periodRange(sp.periode);
  const [logs, vehicles, firstLog] = await Promise.all([
    costLogs(range.from, range.to, sp.vehicule || undefined),
    db.vehicle.findMany({ select: { id: true, plate: true }, orderBy: { plate: "asc" } }),
    db.vehicleLog.findFirst({ orderBy: { date: "asc" }, select: { date: true } }),
  ]);
  const paid = logs.filter((l) => l.cost);
  const total = paid.reduce((a, l) => a + (l.cost ?? 0), 0);

  // par mois
  const months: { key: string; label: string }[] = [];
  for (let d = new Date(range.from); d < range.to && months.length < 12; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)))
    months.push({ key: `${d.getUTCFullYear()}-${d.getUTCMonth()}`, label: MONTHS[d.getUTCMonth()] });
  const byMonth = months.map((m) => ({ label: m.label, cost: paid.filter((l) => `${l.date.getUTCFullYear()}-${l.date.getUTCMonth()}` === m.key).reduce((a, l) => a + (l.cost ?? 0), 0) }));

  // par type d'intervention
  const byKind = LOG_KINDS.map((k) => ({ label: `${k.icon} ${k.label}`, value: paid.filter((l) => l.kind === k.id).reduce((a, l) => a + (l.cost ?? 0), 0) })).filter((r) => r.value > 0).sort((a, b) => b.value - a.value);

  // par véhicule : coût, km parcourus sur la période, coût au km
  const perVehicle = new Map<string, { id: string; plate: string; model: string; cost: number; kmMin: number | null; kmMax: number | null; n: number }>();
  for (const l of logs) {
    const r = perVehicle.get(l.vehicleId) ?? { id: l.vehicle.id, plate: l.vehicle.plate, model: [l.vehicle.brand, l.vehicle.model].filter(Boolean).join(" "), cost: 0, kmMin: null, kmMax: null, n: 0 };
    r.cost += l.cost ?? 0; if (l.cost) r.n++;
    if (l.km != null) { r.kmMin = r.kmMin == null ? l.km : Math.min(r.kmMin, l.km); r.kmMax = r.kmMax == null ? l.km : Math.max(r.kmMax, l.km); }
    perVehicle.set(l.vehicleId, r);
  }
  const rows = [...perVehicle.values()].sort((a, b) => b.cost - a.cost);

  const thisYear = new Date().getUTCFullYear();
  const years = Array.from({ length: Math.max(1, thisYear - (firstLog?.date.getUTCFullYear() ?? thisYear) + 1) }, (_, i) => thisYear - i);
  const qs = (patch: Record<string, string | undefined>) => { const p = new URLSearchParams(); const m = { periode: sp.periode, vehicule: sp.vehicule, ...patch }; for (const [k, v] of Object.entries(m)) if (v) p.set(k, v); return `?${p}`; };

  return (
    <div className="max-w-6xl space-y-6">
      <PageHeader
        title="Dépenses de la flotte"
        subtitle={`${range.label} · montants TTC saisis dans les interventions`}
        actions={<a href={`/api/depenses${qs({})}`} className="btn-secondary">⬇ Export CSV (comptabilité)</a>}
      />
      <form className="flex flex-wrap items-center gap-2">
        <select name="periode" defaultValue={sp.periode ?? ""} className="input w-48">
          <option value="">12 derniers mois</option>
          {years.map((y) => <option key={y} value={y}>Année {y}</option>)}
        </select>
        <select name="vehicule" defaultValue={sp.vehicule ?? ""} className="input w-48">
          <option value="">Tous les véhicules</option>
          {vehicles.map((v) => <option key={v.id} value={v.id}>{v.plate}</option>)}
        </select>
        <button className="btn-secondary">Afficher</button>
      </form>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="card px-4 py-3"><div className="text-xs text-slate-500">Total TTC</div><div className="text-2xl font-semibold">{eur(total)}</div></div>
        <div className="card px-4 py-3"><div className="text-xs text-slate-500">Interventions payantes</div><div className="text-2xl font-semibold">{paid.length}</div></div>
        <div className="card px-4 py-3"><div className="text-xs text-slate-500">Moyenne par véhicule</div><div className="text-2xl font-semibold">{eur(rows.length ? total / rows.length : 0)}</div></div>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card title="Par mois" className="lg:col-span-3">
          <MonthlyCosts rows={byMonth} />
        </Card>
        <Card title="Par type d'intervention" className="lg:col-span-2">
          {byKind.length ? <CostsByKind rows={byKind} /> : <Empty>Aucune dépense sur la période.</Empty>}
        </Card>
      </div>

      <Card title="Par véhicule">
        {rows.length === 0 ? <Empty>Aucune intervention sur la période.</Empty> : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th>Véhicule</th><th className="text-right">Interventions</th><th className="text-right">Km relevés sur la période</th><th className="text-right">Coût TTC</th><th className="text-right">Coût / km</th></tr></thead>
              <tbody>
                {rows.map((r) => {
                  const km = r.kmMin != null && r.kmMax != null ? r.kmMax - r.kmMin : 0;
                  return (
                    <tr key={r.id}>
                      <td><Link href={`/vehicules/${r.id}`} className="flex items-center gap-2"><Plate plate={r.plate} /><span className="text-slate-500">{r.model}</span></Link></td>
                      <td className="text-right tabular-nums">{r.n}</td>
                      <td className="text-right tabular-nums">{km ? `${nb(km)} km` : "—"}</td>
                      <td className="text-right font-medium tabular-nums">{eur(r.cost)}</td>
                      <td className="text-right tabular-nums">{km > 0 && r.cost ? `${(r.cost / km).toFixed(2).replace(".", ",")} €` : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title={`Détail (${paid.length})`}>
        {paid.length === 0 ? <Empty>Aucune dépense.</Empty> : (
          <div className="max-h-[480px] overflow-auto">
            <table className="table">
              <thead><tr><th>Date</th><th>Véhicule</th><th>Type</th><th>Garage / détail</th><th className="text-right">TTC</th></tr></thead>
              <tbody>
                {[...paid].reverse().map((l) => (
                  <tr key={l.id}>
                    <td className="whitespace-nowrap">{l.date.toLocaleDateString("fr-FR", { timeZone: "UTC" })}</td>
                    <td className="font-mono">{l.vehicle.plate}</td>
                    <td>{logKind(l.kind).label}</td>
                    <td className="max-w-sm truncate text-slate-600">{[l.garage, l.description].filter(Boolean).join(" — ")}</td>
                    <td className="text-right tabular-nums">{eur(l.cost ?? 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
