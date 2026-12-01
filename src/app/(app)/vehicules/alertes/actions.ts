"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { requirePerm } from "@/lib/permissions";
import { TRIGGERS, type FleetAction, type FleetRuleData } from "@/lib/fleetRules";
import { syncFleetAlerts } from "@/lib/fleetAlerts";

async function manager() {
  const u = await requireStaff();
  await requirePerm(u, "canManageFleet", "gérer les alertes de la flotte");
  return u;
}

const PRIORITIES = ["BASSE", "NORMALE", "HAUTE", "URGENTE"];

function clean(d: FleetRuleData) {
  if (!TRIGGERS.some((t) => t.id === d.trigger)) throw new Error("Déclencheur inconnu");
  const actions: FleetAction[] = d.actions.flatMap((a): FleetAction[] => {
    if (a.kind === "TASK") {
      if (!a.title.trim()) return [];
      return [{ kind: "TASK", assignTo: a.assignTo || "DRIVER", title: a.title.trim().slice(0, 200), priority: PRIORITIES.includes(a.priority) ? a.priority : "NORMALE", dueInDays: Math.min(365, Math.max(0, Math.round(a.dueInDays) || 0)) }];
    }
    const to = [...new Set(a.to.filter(Boolean))];
    return to.length ? [{ kind: "NOTIFY", to, message: a.message.trim().slice(0, 500) }] : [];
  });
  return {
    name: d.name.trim().slice(0, 120) || "Alerte sans nom",
    active: d.active,
    trigger: d.trigger,
    unit: d.trigger === "REVISION" && d.unit === "KM" ? "KM" : "DAYS",
    threshold: Math.min(100_000, Math.max(0, Math.round(d.threshold) || 0)),
    logKind: d.trigger === "LOG" ? d.logKind || "ANY" : null,
    minCost: d.trigger === "LOG" && d.minCost ? Math.max(0, d.minCost) : null,
    actions: JSON.stringify(actions),
  };
}

export async function saveFleetRule(id: string | null, d: FleetRuleData): Promise<{ error?: string }> {
  await manager();
  const data = clean(d);
  if (data.actions === "[]") return { error: "Ajoutez au moins une action (tâche ou notification)." };
  if (id) await db.fleetAlertRule.update({ where: { id }, data });
  else await db.fleetAlertRule.create({ data });
  await syncFleetAlerts(true); // applique tout de suite la règle à la flotte
  revalidatePath("/vehicules/alertes");
  return {};
}

export async function toggleFleetRule(id: string, active: boolean) {
  await manager();
  await db.fleetAlertRule.update({ where: { id }, data: { active } });
  if (active) await syncFleetAlerts(true);
  revalidatePath("/vehicules/alertes");
}

export async function deleteFleetRule(id: string) {
  await manager();
  await db.fleetAlertRule.delete({ where: { id } });
  revalidatePath("/vehicules/alertes");
}
