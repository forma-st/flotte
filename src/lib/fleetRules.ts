/* Règles d'alerte de la flotte : définitions partagées (serveur et interface). */

export const TRIGGERS = [
  { id: "REVISION", label: "Révision / entretien", help: "Avant la prochaine révision (en km ou en jours)." },
  { id: "CT", label: "Contrôle technique", help: "Avant la date du prochain contrôle technique." },
  { id: "ASSURANCE", label: "Assurance", help: "Avant l'échéance de l'assurance." },
  { id: "LEASE", label: "Fin de contrat de location", help: "Avant la fin du contrat (LLD, LOA, crédit-bail…), pour anticiper la restitution ou le renouvellement." },
  { id: "KM_STALE", label: "Relevé kilométrique ancien", help: "Quand aucun relevé n'a été saisi depuis un certain nombre de jours." },
  { id: "LOG", label: "Intervention saisie", help: "Dès qu'une intervention est enregistrée (sinistre, réparation…)." },
] as const;
export type Trigger = (typeof TRIGGERS)[number]["id"];

/** Destinataires : conducteur attitré, gestionnaires de flotte, ou un membre précis (identifiant). */
export type Who = "DRIVER" | "FLEET_MANAGERS" | (string & {});

export type FleetAction =
  | { kind: "TASK"; assignTo: Who; title: string; priority: "BASSE" | "NORMALE" | "HAUTE" | "URGENTE"; dueInDays: number }
  | { kind: "NOTIFY"; to: Who[]; message: string };

export type FleetRuleData = {
  name: string; active: boolean; trigger: Trigger; unit: "DAYS" | "KM"; threshold: number;
  logKind: string | null; minCost: number | null; actions: FleetAction[];
};

export function parseFleetActions(json: string): FleetAction[] {
  try { const a = JSON.parse(json); return Array.isArray(a) ? a : []; } catch { return []; }
}

/** Titre de tâche proposé par défaut. Variables : {plaque}, {alerte}. */
export const DEFAULT_TASK_TITLE: Record<Trigger, string> = {
  REVISION: "Planifier la révision — {plaque}",
  CT: "Planifier le contrôle technique — {plaque}",
  ASSURANCE: "Renouveler l'assurance — {plaque}",
  LEASE: "Préparer la fin de contrat — {plaque}",
  KM_STALE: "Saisir le kilométrage — {plaque}",
  LOG: "Traiter l'intervention — {plaque}",
};

const nb = (n: number) => new Intl.NumberFormat("fr-FR").format(n);

export function describeCondition(r: Pick<FleetRuleData, "trigger" | "unit" | "threshold" | "logKind" | "minCost">, logLabel: (k: string) => string) {
  const t = r.threshold;
  switch (r.trigger) {
    case "REVISION": return r.unit === "KM" ? (t > 0 ? `${nb(t)} km avant la révision` : "Révision dépassée (km)") : t > 0 ? `${t} jours avant la date de révision` : "Date de révision dépassée";
    case "CT": return t > 0 ? `${t} jours avant le contrôle technique` : "Contrôle technique dépassé";
    case "ASSURANCE": return t > 0 ? `${t} jours avant l'échéance d'assurance` : "Assurance échue";
    case "LEASE": return t > 0 ? `${t} jours avant la fin du contrat de location` : "Contrat de location terminé";
    case "KM_STALE": return `Aucun relevé kilométrique depuis ${t} jours`;
    case "LOG": return `Intervention « ${r.logKind && r.logKind !== "ANY" ? logLabel(r.logKind) : "tout type"} » saisie${r.minCost ? ` d'au moins ${nb(r.minCost)} €` : ""}`;
  }
}

export function whoLabel(w: Who, users: { id: string; name: string }[]) {
  return w === "DRIVER" ? "le conducteur" : w === "FLEET_MANAGERS" ? "les gestionnaires de flotte" : users.find((u) => u.id === w)?.name ?? "membre supprimé";
}

export function describeFleetAction(a: FleetAction, users: { id: string; name: string }[]) {
  if (a.kind === "TASK")
    return `Tâche « ${a.title} » pour ${whoLabel(a.assignTo, users)} (priorité ${a.priority.toLowerCase()}, échéance J+${a.dueInDays})`;
  const to = (w: Who) => (w === "DRIVER" ? "au conducteur" : w === "FLEET_MANAGERS" ? "aux gestionnaires de flotte" : `à ${whoLabel(w, users)}`);
  return `Notification ${a.to.map(to).join(", ")}${a.message ? ` : « ${a.message} »` : ""}`;
}
