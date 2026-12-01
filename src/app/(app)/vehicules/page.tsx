import Link from "next/link";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { permsFor } from "@/lib/permissions";
import { ALERT_STYLE, vehicleAlerts, vehicleWhere } from "@/lib/fleet";
import { syncFleetAlerts } from "@/lib/fleetAlerts";
import { date, eur } from "@/lib/format";
import { Plate } from "@/components/Plate";
import { Badge, Empty, PageHeader } from "@/components/ui";

export const metadata = { title: "Flotte" };
const nb = (n: number) => new Intl.NumberFormat("fr-FR").format(n);

export default async function Fleet({ searchParams }: { searchParams: Promise<{ archives?: string }> }) {
  const user = await requireStaff();
  const perms = await permsFor(user);
  const { archives } = await searchParams;
  await syncFleetAlerts();
  const yearAgo = new Date(Date.now() - 365 * 864e5);
  const vehicles = await db.vehicle.findMany({
    where: { ...vehicleWhere(user, perms), active: !archives },
    include: { driver: { select: { name: true } }, logs: { where: { kind: "KM" }, orderBy: { date: "desc" }, take: 1, select: { date: true } } },
    orderBy: { plate: "asc" },
  });
  const costs = perms.canManageFleet
    ? await db.vehicleLog.groupBy({ by: ["vehicleId"], where: { date: { gte: yearAgo }, vehicleId: { in: vehicles.map((v) => v.id) } }, _sum: { cost: true } })
    : [];
  const rows = vehicles.map((v) => ({ v, alerts: vehicleAlerts(v, v.logs[0]?.date), cost: costs.find((c) => c.vehicleId === v.id)?._sum.cost ?? 0 }));
  const alertCount = rows.filter((r) => r.alerts.some((a) => a.level !== "info")).length;
  const totalCost = costs.reduce((a, c) => a + (c._sum.cost ?? 0), 0);

  return (
    <div>
      <PageHeader
        title="Flotte de véhicules"
        subtitle={<Link href={archives ? "/vehicules" : "/vehicules?archives=1"} className="hover:underline">{archives ? "← Véhicules en service" : "Voir les véhicules sortis de la flotte"}</Link>}
        actions={perms.canManageFleet ? <><Link href="/vehicules/alertes" className="btn-secondary">🔔 Règles d'alerte</Link><Link href="/vehicules/nouveau" className="btn-primary">+ Ajouter un véhicule</Link></> : undefined}
      />
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <div className="card px-4 py-3"><div className="text-xs text-slate-500">Véhicules</div><div className="text-2xl font-semibold">{vehicles.length}</div></div>
        <div className={`card px-4 py-3 ${alertCount ? "border-l-4 border-l-amber-500" : ""}`}><div className="text-xs text-slate-500">Avec une échéance proche ou dépassée</div><div className="text-2xl font-semibold">{alertCount}</div></div>
        {perms.canManageFleet && <div className="card px-4 py-3"><div className="text-xs text-slate-500">Dépenses sur 12 mois (TTC)</div><div className="text-2xl font-semibold">{eur(totalCost)}</div></div>}
      </div>
      <div className="card overflow-x-auto">
        {rows.length === 0 ? <Empty>{perms.fleetScope === "own" ? "Aucun véhicule ne vous est attribué." : "Aucun véhicule."}</Empty> : (
          <table className="table">
            <thead><tr><th>Véhicule</th><th>Conducteur</th><th className="text-right">Kilométrage</th><th>Révision</th><th>Contrôle technique</th><th>Alertes</th>{perms.canManageFleet && <th className="text-right">Coûts 12 mois</th>}</tr></thead>
            <tbody>
              {rows.map(({ v, alerts, cost }) => (
                <tr key={v.id} className="hover:bg-slate-50">
                  <td><Link href={`/vehicules/${v.id}`} className="flex items-center gap-3"><Plate plate={v.plate} /><span className="text-sm text-slate-600">{[v.brand, v.model].filter(Boolean).join(" ")}</span></Link></td>
                  <td>{v.driver?.name ?? <span className="text-slate-400">Pool</span>}</td>
                  <td className="text-right tabular-nums">{nb(v.currentKm)} km<div className="text-xs text-slate-400">{v.logs[0] ? `relevé ${date(v.logs[0].date)}` : ""}</div></td>
                  <td className="text-sm">{v.nextServiceKm ? `${nb(v.nextServiceKm)} km` : "—"}<div className="text-xs text-slate-500">{v.nextServiceDate ? date(v.nextServiceDate) : ""}</div></td>
                  <td className="text-sm">{date(v.ctDate)}</td>
                  <td><div className="flex flex-wrap gap-1">{alerts.length ? alerts.map((a) => <Badge key={a.code} className={ALERT_STYLE[a.level]}>{a.label}</Badge>) : <Badge className="bg-emerald-100 text-emerald-700">À jour</Badge>}</div></td>
                  {perms.canManageFleet && <td className="text-right tabular-nums">{eur(cost)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
