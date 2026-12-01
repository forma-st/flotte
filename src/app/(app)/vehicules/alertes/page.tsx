import Link from "next/link";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { pagePerm } from "@/lib/permissions";
import { parseFleetActions, type FleetRuleData } from "@/lib/fleetRules";
import { FleetRulesManager } from "@/components/FleetRulesManager";
import { Plate } from "@/components/Plate";
import { Back, Card, PageHeader } from "@/components/ui";

export const metadata = { title: "Règles d'alerte de la flotte" };
const fmt = (d: Date) => d.toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" });

export default async function FleetRules() {
  await pagePerm(await requireStaff(), "canManageFleet");
  const [rules, users, fires] = await Promise.all([
    db.fleetAlertRule.findMany({ orderBy: [{ trigger: "asc" }, { threshold: "desc" }] }),
    db.user.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.fleetAlertFire.findMany({ orderBy: { at: "desc" }, take: 15, include: { rule: { select: { name: true } }, vehicle: { select: { id: true, plate: true } } } }),
  ]);
  return (
    <div className="max-w-5xl space-y-6">
      <Back href="/vehicules">Flotte</Back>
      <PageHeader title="Règles d'alerte de la flotte" subtitle="Les échéances et interventions déclenchent automatiquement des tâches et des notifications, une seule fois par échéance." />
      <FleetRulesManager
        rules={rules.map((r) => ({ id: r.id, name: r.name, active: r.active, trigger: r.trigger as FleetRuleData["trigger"], unit: r.unit as "DAYS" | "KM", threshold: r.threshold, logKind: r.logKind, minCost: r.minCost, actions: parseFleetActions(r.actions) }))}
        users={users}
      />
      <Card title="Derniers déclenchements">
        {fires.length === 0 ? <p className="text-sm text-slate-500">Aucune alerte déclenchée pour l'instant.</p> : (
          <ul className="divide-y divide-slate-100 text-sm">
            {fires.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center gap-3 py-2">
                <span className="w-28 shrink-0 text-slate-500">{fmt(f.at)}</span>
                <Link href={`/vehicules/${f.vehicle.id}`}><Plate plate={f.vehicle.plate} /></Link>
                <span className="font-medium">{f.label}</span>
                <span className="text-slate-500">· {f.rule.name}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
