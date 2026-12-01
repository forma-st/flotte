import { notFound } from "next/navigation";
import type { Prisma, User } from "@prisma/client";

export const ROLES = [
  { id: "ADMIN", label: "Administrateur", help: "Accès total : flotte, règles d'alerte, équipe et sécurité." },
  { id: "GESTIONNAIRE", label: "Gestionnaire de flotte", help: "Gère tous les véhicules, les interventions, les coûts et les règles d'alerte." },
  { id: "CONDUCTEUR", label: "Conducteur", help: "Voit ses véhicules, saisit kilométrage et interventions, traite ses tâches." },
] as const;
export const STAFF_ROLES = ROLES.map((r) => r.id) as string[];
export const roleLabel = (r: string) => ROLES.find((x) => x.id === r)?.label ?? r;

export type Scope = "all" | "own";
export type Perms = {
  fleetScope: Scope;
  canManageFleet: boolean;
  tasksScope: Scope;
  canAssignOthers: boolean;
  canManageTeam: boolean;
};

export async function permsFor(user: Pick<User, "role">): Promise<Perms> {
  if (user.role === "ADMIN") return { fleetScope: "all", canManageFleet: true, tasksScope: "all", canAssignOthers: true, canManageTeam: true };
  if (user.role === "GESTIONNAIRE") return { fleetScope: "all", canManageFleet: true, tasksScope: "all", canAssignOthers: true, canManageTeam: false };
  return { fleetScope: "own", canManageFleet: false, tasksScope: "own", canAssignOthers: false, canManageTeam: false };
}

/** Gestionnaires de flotte (destinataires des alertes). */
export const FLEET_MANAGER_ROLES = ["ADMIN", "GESTIONNAIRE"];

export function taskWhere(user: Pick<User, "id">, p: Perms): Prisma.TaskWhereInput {
  return p.tasksScope === "all" ? {} : { OR: [{ assigneeId: user.id }, { createdById: user.id }, { vehicle: { driverId: user.id } }] };
}

export class ForbiddenError extends Error {
  constructor(what: string) {
    super(`Vous n'avez pas le droit de ${what}. Demandez à un administrateur.`);
  }
}

export async function requirePerm(user: Pick<User, "role">, key: keyof Perms, what: string) {
  const p = await permsFor(user);
  if (!p[key]) throw new ForbiddenError(what);
  return p;
}

/** Pour une page : renvoie au tableau de bord si le droit manque. */
export async function pagePerm(user: Pick<User, "role">, key: keyof Perms) {
  const p = await permsFor(user);
  if (!p[key]) {
    const { redirect } = await import("next/navigation");
    redirect("/?acces=refuse");
  }
  return p;
}

export { notFound };
