import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { permsFor } from "@/lib/permissions";
import { ALERT_STYLE, FUELS, logKind, ownershipLabel, vehicleAlerts, vehicleWhere } from "@/lib/fleet";
import { date, eur } from "@/lib/format";
import { Plate } from "@/components/Plate";
import { VehicleLogForm } from "@/components/VehicleLogForm";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Back, Badge, Card, Empty } from "@/components/ui";
import { addVehicleLog, deleteVehicle, deleteVehicleLog, setVehicleActive } from "../actions";

export const metadata = { title: "Véhicule" };
const nb = (n: number | null | undefined) => (n == null ? "—" : `${new Intl.NumberFormat("fr-FR").format(n)} km`);

export default async function VehiclePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireStaff();
  const perms = await permsFor(user);
  const v = await db.vehicle.findFirst({
    where: { id, ...vehicleWhere(user, perms) },
    include: { driver: { select: { name: true } }, tasks: { where: { status: { not: "FAIT" } }, orderBy: { dueDate: "asc" }, include: { assignee: { select: { name: true } } } }, logs: { include: { user: { select: { name: true } } }, orderBy: [{ date: "desc" }, { createdAt: "desc" }], take: 200 } },
  });
  if (!v) notFound();
  const lastKm = v.logs.find((l) => l.kind === "KM")?.date;
  const alerts = vehicleAlerts(v, lastKm);
  const yearAgo = new Date(Date.now() - 365 * 864e5);
  const cost12 = v.logs.filter((l) => l.date >= yearAgo).reduce((a, l) => a + (l.cost ?? 0), 0);
  const costAll = v.logs.reduce((a, l) => a + (l.cost ?? 0), 0);
  const firstKm = [...v.logs].reverse().find((l) => l.km != null);
  const kmDone = firstKm?.km != null ? v.currentKm - firstKm.km : 0;

  return (
    <div className="max-w-5xl space-y-6">
      <Back href="/vehicules">Flotte</Back>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <Plate plate={v.plate} size="lg" />
          <div>
            <h1 className="text-xl font-semibold">{[v.brand, v.model].filter(Boolean).join(" ") || "Véhicule"}{v.year ? ` (${v.year})` : ""}</h1>
            <div className="text-sm text-slate-500">{FUELS.find(([k]) => k === v.fuel)?.[1] ?? ""}{v.fuel ? " · " : ""}Conducteur : {v.driver?.name ?? "pool"}{!v.active && " · sorti de la flotte"}</div>
          </div>
        </div>
        {perms.canManageFleet && <Link href={`/vehicules/${id}/modifier`} className="btn-primary">Modifier</Link>}
      </div>

      <div className="flex flex-wrap gap-2">
        {alerts.length ? alerts.map((a) => <Badge key={a.code} className={`${ALERT_STYLE[a.level]} px-3 py-1 text-sm`}>{a.level === "danger" ? "⚠ " : ""}{a.label}</Badge>) : <Badge className="bg-emerald-100 px-3 py-1 text-sm text-emerald-700">✓ Toutes les échéances sont à jour</Badge>}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card px-4 py-3"><div className="text-xs text-slate-500">Kilométrage</div><div className="text-xl font-semibold">{nb(v.currentKm)}</div><div className="text-xs text-slate-500">{lastKm ? `relevé le ${date(lastKm)}` : "aucun relevé"}</div></div>
        <div className="card px-4 py-3"><div className="text-xs text-slate-500">Prochaine révision</div><div className="text-xl font-semibold">{nb(v.nextServiceKm)}</div><div className="text-xs text-slate-500">{v.nextServiceDate ? `ou le ${date(v.nextServiceDate)}` : v.serviceEveryKm ? `tous les ${nb(v.serviceEveryKm)}` : ""}</div></div>
        <div className="card px-4 py-3"><div className="text-xs text-slate-500">Contrôle technique / assurance</div><div className="text-sm font-semibold">CT : {date(v.ctDate)}</div><div className="text-sm font-semibold">Assurance : {date(v.insuranceDate)}</div></div>
        {perms.canManageFleet && <div className="card px-4 py-3"><div className="text-xs text-slate-500">Coûts TTC</div><div className="text-xl font-semibold">{eur(cost12)}</div><div className="text-xs text-slate-500">sur 12 mois · {eur(costAll)} au total{kmDone > 0 && costAll ? ` · ${(costAll / kmDone).toFixed(2).replace(".", ",")} €/km` : ""}</div></div>}
      </div>

      {v.tasks.length > 0 && (
        <Card title={`Tâches en cours (${v.tasks.length})`} actions={perms.canManageFleet ? <Link href="/vehicules/alertes" className="text-sm text-link-600 hover:underline">Règles d'alerte</Link> : undefined}>
          <ul className="divide-y divide-slate-100 text-sm">
            {v.tasks.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <Link href={`/taches?q=${encodeURIComponent(v.plate)}`} className="font-medium hover:underline">{t.priority === "URGENTE" ? "⚠ " : ""}{t.title}</Link>
                <span className="text-slate-500">{t.assignee?.name ?? "non assignée"}{t.dueDate ? ` · pour le ${date(t.dueDate)}` : ""}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {(v.vin || v.site || v.fuelCard || v.ownership) && (
        <Card title="Fiche administrative">
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
            {v.vin && <div><dt className="text-xs text-slate-500">N° de série (VIN)</dt><dd className="font-mono">{v.vin}</dd></div>}
            {v.site && <div><dt className="text-xs text-slate-500">Site / agence</dt><dd>{v.site}</dd></div>}
            {v.fuelCard && <div><dt className="text-xs text-slate-500">Carte carburant</dt><dd>{v.fuelCard}</dd></div>}
            {v.ownership && <div><dt className="text-xs text-slate-500">Financement</dt><dd>{ownershipLabel(v.ownership)}{v.leaseCompany ? ` — ${v.leaseCompany}` : ""}</dd></div>}
            {v.leaseEndDate && <div><dt className="text-xs text-slate-500">Fin de contrat</dt><dd>{date(v.leaseEndDate)}</dd></div>}
            {v.leaseKm && <div><dt className="text-xs text-slate-500">Kilométrage contractuel</dt><dd>{nb(v.leaseKm)} <span className="text-slate-500">({nb(Math.max(0, v.leaseKm - v.currentKm))} restants)</span></dd></div>}
          </dl>
        </Card>
      )}

      <div id="saisie" className="scroll-mt-4"><Card title="Ajouter un relevé ou une intervention">
        <VehicleLogForm action={addVehicleLog.bind(null, id)} currentKm={v.currentKm} />
      </Card></div>

      <Card title={`Historique (${v.logs.length})`}>
        {v.logs.length === 0 ? <Empty>Aucune entrée.</Empty> : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th>Date</th><th>Type</th><th>Détail</th><th className="text-right">Kilométrage</th><th className="text-right">Coût TTC</th><th>Saisi par</th>{perms.canManageFleet && <th />}</tr></thead>
              <tbody>
                {v.logs.map((l) => {
                  const k = logKind(l.kind);
                  return (
                    <tr key={l.id}>
                      <td className="whitespace-nowrap">{date(l.date)}</td>
                      <td className="whitespace-nowrap">{k.icon} {k.label}</td>
                      <td className="text-sm">{[l.description, l.garage].filter(Boolean).join(" · ") || "—"}</td>
                      <td className="text-right tabular-nums">{nb(l.km)}</td>
                      <td className="text-right tabular-nums">{l.cost != null ? eur(l.cost) : "—"}</td>
                      <td className="text-xs text-slate-500">{l.user?.name ?? "—"}</td>
                      {perms.canManageFleet && <td><form action={deleteVehicleLog.bind(null, l.id)}><button className="text-xs text-slate-400 hover:text-brand-600">Supprimer</button></form></td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {v.notes && <Card title="Notes"><p className="text-sm whitespace-pre-wrap">{v.notes}</p></Card>}

      {perms.canManageFleet && (
        <div className="flex justify-end gap-3">
          <form action={setVehicleActive.bind(null, id, !v.active)}><button className="btn-secondary">{v.active ? "Sortir de la flotte" : "Remettre en service"}</button></form>
          <ConfirmButton action={deleteVehicle.bind(null, id)} label="Supprimer" title={`Supprimer ${v.plate} ?`} message="Le véhicule et tout son historique seront supprimés. Pour garder l'historique, utilisez « Sortir de la flotte »." />
        </div>
      )}
    </div>
  );
}
