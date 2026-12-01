import Link from "next/link";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { permsFor } from "@/lib/permissions";
import { ALERT_STYLE, logKind, vehicleAlerts, vehicleWhere } from "@/lib/fleet";
import { syncFleetAlerts } from "@/lib/fleetAlerts";
import { date, eur } from "@/lib/format";
import { isOverdue, taskPriority } from "@/lib/tasks";
import { FleetAlertBanner } from "@/components/FleetAlertBanner";
import { Plate } from "@/components/Plate";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";

export const metadata = { title: "Tableau de bord" };
const DAY = 864e5;
const nb = (n: number) => new Intl.NumberFormat("fr-FR").format(n);

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ acces?: string }> }) {
  const user = await requireStaff();
  const perms = await permsFor(user);
  const { acces } = await searchParams;
  await syncFleetAlerts();
  const scope = vehicleWhere(user, perms);
  const yearAgo = new Date(Date.now() - 365 * DAY);
  const [vehicles, tasks, logs, cost12] = await Promise.all([
    db.vehicle.findMany({ where: { ...scope, active: true }, include: { driver: { select: { name: true } }, logs: { where: { kind: "KM" }, orderBy: { date: "desc" }, take: 1, select: { date: true } } }, orderBy: { plate: "asc" } }),
    db.task.findMany({ where: { assigneeId: user.id, status: { not: "FAIT" } }, include: { vehicle: { select: { plate: true } } }, orderBy: [{ dueDate: "asc" }], take: 8 }),
    db.vehicleLog.findMany({ where: { vehicle: scope, kind: { not: "KM" } }, include: { vehicle: { select: { id: true, plate: true } }, user: { select: { name: true } } }, orderBy: [{ date: "desc" }, { createdAt: "desc" }], take: 8 }),
    perms.canManageFleet ? db.vehicleLog.aggregate({ where: { date: { gte: yearAgo } }, _sum: { cost: true } }) : null,
  ]);
  const alerts = vehicles.map((v) => vehicleAlerts(v, v.logs[0]?.date));
  const late = alerts.filter((a) => a.some((x) => x.level === "danger")).length;
  const soon = alerts.filter((a) => a.some((x) => x.level === "warn") && !a.some((x) => x.level === "danger")).length;

  // échéances des 90 prochains jours (et dépassées), toutes catégories confondues
  const horizon = Date.now() + 90 * DAY;
  const deadlines = vehicles.flatMap((v) => [
    { v, what: "Contrôle technique", at: v.ctDate },
    { v, what: "Révision", at: v.nextServiceDate },
    { v, what: "Assurance", at: v.insuranceDate },
    { v, what: "Fin de contrat", at: v.leaseEndDate },
  ].filter((x): x is { v: typeof v; what: string; at: Date } => !!x.at && x.at.getTime() <= horizon))
    .sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, 12);

  return (
    <div className="space-y-6">
      <PageHeader title={`Bonjour ${user.name.split(" ")[0]}`} subtitle={perms.fleetScope === "all" ? "Vue d'ensemble de la flotte" : "Vos véhicules"} />
      {acces === "refuse" && <div className="rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-900">Cette page est réservée aux gestionnaires de la flotte.</div>}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Link href="/vehicules" className="card px-4 py-3 hover:border-link-500"><div className="text-xs text-slate-500">Véhicules en service</div><div className="text-2xl font-semibold">{vehicles.length}</div></Link>
        <div className={`card px-4 py-3 ${late ? "border-l-4 border-l-red-600" : ""}`}><div className="text-xs text-slate-500">Échéance dépassée</div><div className={`text-2xl font-semibold ${late ? "text-red-700" : ""}`}>{late}</div></div>
        <div className={`card px-4 py-3 ${soon ? "border-l-4 border-l-amber-500" : ""}`}><div className="text-xs text-slate-500">Échéance proche</div><div className="text-2xl font-semibold">{soon}</div></div>
        {cost12 ? (
          <Link href="/depenses" className="card px-4 py-3 hover:border-link-500"><div className="text-xs text-slate-500">Dépenses sur 12 mois (TTC)</div><div className="text-2xl font-semibold">{eur(cost12._sum.cost ?? 0)}</div></Link>
        ) : (
          <Link href="/taches" className="card px-4 py-3 hover:border-link-500"><div className="text-xs text-slate-500">Mes tâches ouvertes</div><div className="text-2xl font-semibold">{tasks.length}</div></Link>
        )}
      </div>

      <FleetAlertBanner user={user} perms={perms} />

      {perms.fleetScope === "own" && vehicles.length > 0 && (
        <Card title="Saisir un relevé ou une intervention">
          <div className="flex flex-wrap gap-3">
            {vehicles.map((v) => (
              <Link key={v.id} href={`/vehicules/${v.id}#saisie`} className="flex items-center gap-3 rounded-lg border border-slate-200 px-3 py-2 hover:border-link-500">
                <Plate plate={v.plate} /><span className="text-sm text-slate-600">{nb(v.currentKm)} km</span>
              </Link>
            ))}
          </div>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Prochaines échéances (90 jours)">
          {deadlines.length === 0 ? <Empty>Aucune échéance dans les 90 prochains jours.</Empty> : (
            <ul className="divide-y divide-slate-100 text-sm">
              {deadlines.map((d, i) => {
                const days = Math.ceil((d.at.getTime() - Date.now()) / DAY);
                return (
                  <li key={i} className="flex items-center gap-3 py-2">
                    <Link href={`/vehicules/${d.v.id}`}><Plate plate={d.v.plate} /></Link>
                    <span className="flex-1">{d.what}</span>
                    <span className="text-slate-500">{date(d.at)}</span>
                    <Badge className={ALERT_STYLE[days < 0 ? "danger" : days <= 30 ? "warn" : "info"]}>{days < 0 ? `dépassé de ${-days} j` : days === 0 ? "aujourd'hui" : `J-${days}`}</Badge>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card title="Mes tâches" actions={<Link href="/taches" className="text-sm text-link-600 hover:underline">Toutes →</Link>}>
          {tasks.length === 0 ? <Empty>Rien à faire pour l'instant.</Empty> : (
            <ul className="divide-y divide-slate-100 text-sm">
              {tasks.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center gap-2 py-2">
                  <Link href={`/taches?q=${encodeURIComponent(t.vehicle?.plate ?? t.title)}`} className="min-w-0 flex-1 truncate font-medium hover:underline">{t.title}</Link>
                  <span className={`rounded px-1.5 py-0.5 text-xs font-semibold text-white ${taskPriority(t.priority).cell}`}>{taskPriority(t.priority).label}</span>
                  <span className={isOverdue(t) ? "font-semibold text-brand-600" : "text-slate-500"}>{t.dueDate ? date(t.dueDate) : ""}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title="Dernières interventions">
        {logs.length === 0 ? <Empty>Aucune intervention saisie.</Empty> : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead><tr><th>Date</th><th>Véhicule</th><th>Intervention</th><th>Détail</th><th className="text-right">Coût TTC</th></tr></thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="whitespace-nowrap">{date(l.date)}</td>
                    <td><Link href={`/vehicules/${l.vehicle.id}`}><Plate plate={l.vehicle.plate} /></Link></td>
                    <td>{logKind(l.kind).icon} {logKind(l.kind).label}</td>
                    <td className="max-w-xs truncate text-slate-600" title={l.description ?? ""}>{[l.garage, l.description].filter(Boolean).join(" — ")}{l.user ? <span className="text-slate-400"> · {l.user.name}</span> : null}</td>
                    <td className="text-right tabular-nums">{l.cost != null ? eur(l.cost) : "—"}</td>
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
