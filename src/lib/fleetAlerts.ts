import { Prisma, type FleetAlertRule, type Vehicle, type VehicleLog } from "@prisma/client";
import { db } from "./db";
import { notify } from "./notify";
import { addDays, startOfDay } from "./tasks";
import { logKind } from "./fleet";
import { FLEET_MANAGER_ROLES } from "./permissions";
import { parseFleetActions, type Who } from "./fleetRules";

const DAY = 864e5;
const nb = (n: number) => new Intl.NumberFormat("fr-FR").format(n);
const daysUntil = (d: Date) => Math.ceil((d.getTime() - Date.now()) / DAY);
const dayKey = (d: Date) => d.toISOString().slice(0, 10);
const until = (d: number, what: string, late: string) => (d < 0 ? `${late} depuis ${-d} j` : d === 0 ? `${what} aujourd'hui` : `${what} dans ${d} j`);

type Hit = { key: string; label: string };

/** La règle s'applique-t-elle à ce véhicule maintenant ? (règles d'échéance) */
function evaluate(rule: FleetAlertRule, v: Vehicle, lastKmAt: Date | null): Hit | null {
  const t = rule.threshold;
  switch (rule.trigger) {
    case "REVISION":
      if (rule.unit === "KM") {
        if (v.nextServiceKm == null) return null;
        const left = v.nextServiceKm - v.currentKm;
        if (left > t) return null;
        return { key: `km:${v.nextServiceKm}`, label: left <= 0 ? `Révision dépassée de ${nb(-left)} km` : `Révision dans ${nb(left)} km` };
      }
      if (!v.nextServiceDate || daysUntil(v.nextServiceDate) > t) return null;
      return { key: `d:${dayKey(v.nextServiceDate)}`, label: until(daysUntil(v.nextServiceDate), "Révision", "Révision en retard") };
    case "CT":
      if (!v.ctDate || daysUntil(v.ctDate) > t) return null;
      return { key: `d:${dayKey(v.ctDate)}`, label: until(daysUntil(v.ctDate), "Contrôle technique", "Contrôle technique dépassé") };
    case "ASSURANCE":
      if (!v.insuranceDate || daysUntil(v.insuranceDate) > t) return null;
      return { key: `d:${dayKey(v.insuranceDate)}`, label: until(daysUntil(v.insuranceDate), "Échéance d'assurance", "Assurance échue") };
    case "LEASE":
      if (!v.leaseEndDate || daysUntil(v.leaseEndDate) > t) return null;
      return { key: `d:${dayKey(v.leaseEndDate)}`, label: until(daysUntil(v.leaseEndDate), "Fin de contrat", "Contrat terminé") };
    case "KM_STALE": {
      const since = lastKmAt ?? v.createdAt;
      const d = Math.floor((Date.now() - since.getTime()) / DAY);
      if (d < t) return null;
      return { key: `km-stale:${dayKey(since)}`, label: `Aucun relevé kilométrique depuis ${d} j` };
    }
  }
  return null;
}

/** Gestionnaires de flotte : administrateurs et gestionnaires. */
async function fleetManagers() {
  return (await db.user.findMany({ where: { role: { in: FLEET_MANAGER_ROLES }, active: true }, select: { id: true }, orderBy: { createdAt: "asc" } })).map((u) => u.id);
}

async function fire(rule: FleetAlertRule, v: Vehicle, hit: Hit, actorId: string | null, managers: string[]) {
  // une seule fois par règle, véhicule et échéance (contrainte d'unicité)
  try {
    await db.fleetAlertFire.create({ data: { ruleId: rule.id, vehicleId: v.id, key: hit.key, label: hit.label } });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return false;
    throw e;
  }
  const resolve = (w: Who): string[] => (w === "DRIVER" ? (v.driverId ? [v.driverId] : managers) : w === "FLEET_MANAGERS" ? managers : [w]);
  const fill = (txt: string) => txt.replaceAll("{plaque}", v.plate).replaceAll("{alerte}", hit.label);
  const link = `/vehicules/${v.id}`;
  for (const a of parseFleetActions(rule.actions)) {
    if (a.kind === "TASK") {
      const title = fill(a.title || "Alerte véhicule — {plaque}").slice(0, 200);
      const open = await db.task.findFirst({ where: { title, status: { not: "FAIT" } } });
      if (open) { // déjà une tâche ouverte : on la rattache simplement au véhicule
        if (!open.vehicleId) await db.task.update({ where: { id: open.id }, data: { vehicleId: v.id } });
        continue;
      }
      const assigneeId = resolve(a.assignTo)[0] ?? actorId;
      const due = new Date(addDays(startOfDay(), Math.max(0, a.dueInDays)).getTime() + 12 * 36e5);
      await db.task.create({ data: { title, description: `${hit.label}\nRègle d'alerte : ${rule.name}`, type: "TACHE", priority: a.priority, dueDate: due, assigneeId, createdById: actorId, vehicleId: v.id } });
      await notify([assigneeId], { type: "TASK", title: `🚗 Nouvelle tâche : ${title}`, body: hit.label, link }, actorId);
    } else {
      const ids = a.to.flatMap(resolve);
      await notify(ids, { type: "SYSTEM", title: `🚗 ${v.plate} : ${hit.label}`, body: a.message ? fill(a.message) : rule.name, link }, null);
    }
  }
  return true;
}

/** Applique les règles d'échéance à un véhicule (et, si fourni, la règle « intervention saisie »). */
export async function runFleetRules(v: Vehicle, opts: { actorId?: string | null; log?: VehicleLog } = {}) {
  if (!v.active) return 0;
  const rules = await db.fleetAlertRule.findMany({ where: { active: true } });
  if (!rules.length) return 0;
  const managers = await fleetManagers();
  const lastKm = await db.vehicleLog.findFirst({ where: { vehicleId: v.id, kind: "KM" }, orderBy: { date: "desc" }, select: { date: true } });
  let n = 0;
  for (const r of rules) {
    let hit: Hit | null = null;
    if (r.trigger === "LOG") {
      const l = opts.log;
      if (l && (!r.logKind || r.logKind === "ANY" || r.logKind === l.kind) && (!r.minCost || (l.cost ?? 0) >= r.minCost))
        hit = { key: `log:${l.id}`, label: `${logKind(l.kind).label} saisi${l.cost ? ` (${nb(l.cost)} €)` : ""}${l.description ? ` : ${l.description.slice(0, 80)}` : ""}` };
    } else hit = evaluate(r, v, lastKm?.date ?? null);
    if (hit && (await fire(r, v, hit, opts.actorId ?? null, managers))) n++;
  }
  return n;
}

/** Vérifie toute la flotte : au plus une fois par heure lors des visites, ou chaque jour par la tâche planifiée. */
export async function syncFleetAlerts(force = false) {
  const key = "fleet.alertsSyncedAt";
  const last = await db.setting.findUnique({ where: { key } });
  if (!force && last && Date.now() - new Date(last.value).getTime() < 3600_000) return;
  await db.setting.upsert({ where: { key }, create: { key, value: new Date().toISOString() }, update: { value: new Date().toISOString() } });
  const vehicles = await db.vehicle.findMany({ where: { active: true } });
  for (const v of vehicles) await runFleetRules(v);
}
