import type { Prisma, User, Vehicle } from "@prisma/client";
import type { Perms } from "./permissions";

export const LOG_KINDS = [
  { id: "KM", label: "Relevé kilométrique", icon: "⏱" },
  { id: "REVISION", label: "Révision / entretien", icon: "🔧" },
  { id: "REPARATION", label: "Réparation", icon: "🛠" },
  { id: "PNEUS", label: "Pneus", icon: "◎" },
  { id: "CT", label: "Contrôle technique", icon: "✔" },
  { id: "CARBURANT", label: "Carburant / recharge", icon: "⛽" },
  { id: "SINISTRE", label: "Sinistre / dommage", icon: "⚠" },
  { id: "AUTRE", label: "Autre", icon: "•" },
] as const;
export const logKind = (id: string) => LOG_KINDS.find((k) => k.id === id) ?? LOG_KINDS[LOG_KINDS.length - 1];

export const OWNERSHIPS = [["ACHAT", "Achat"], ["LLD", "Location longue durée"], ["LOA", "LOA"], ["CREDIT_BAIL", "Crédit-bail"], ["LOCATION", "Location courte"]] as const;
export const ownershipLabel = (k: string | null) => OWNERSHIPS.find(([x]) => x === k)?.[1] ?? null;
export const isLeased = (k: string | null) => !!k && k !== "ACHAT";

export const FUELS = [["DIESEL", "Diesel"], ["ESSENCE", "Essence"], ["HYBRIDE", "Hybride"], ["ELECTRIQUE", "Électrique"], ["GPL", "GPL"]] as const;

/** « ab123cd » -> « AB-123-CD » ; les anciennes plaques (123 ABC 45) sont gardées en majuscules. */
export function normalizePlate(raw: string) {
  const s = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const m = /^([A-Z]{2})(\d{3})([A-Z]{2})$/.exec(s);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return raw.toUpperCase().replace(/\s+/g, " ").trim();
}
export const isSivPlate = (p: string) => /^[A-Z]{2}-\d{3}-[A-Z]{2}$/.test(p);

export function vehicleWhere(user: Pick<User, "id">, p: Perms): Prisma.VehicleWhereInput {
  return p.fleetScope === "all" ? {} : { driverId: user.id };
}

export type Alert = { level: "danger" | "warn" | "info"; code: "REVISION" | "CT" | "ASSURANCE" | "LEASE" | "LEASE_KM" | "KM"; label: string };

const days = (d: Date) => Math.ceil((d.getTime() - Date.now()) / 864e5);
const nb = (n: number) => new Intl.NumberFormat("fr-FR").format(n);

/** Alertes d'un véhicule (révision, contrôle technique, assurance, relevé ancien). */
export function vehicleAlerts(v: Pick<Vehicle, "currentKm" | "nextServiceKm" | "nextServiceDate" | "ctDate" | "insuranceDate"> & Partial<Pick<Vehicle, "leaseEndDate" | "leaseKm">>, lastKmAt?: Date | null): Alert[] {
  const out: Alert[] = [];
  if (v.nextServiceKm != null) {
    const left = v.nextServiceKm - v.currentKm;
    if (left <= 0) out.push({ level: "danger", code: "REVISION", label: `Révision dépassée de ${nb(-left)} km` });
    else if (left <= 1500) out.push({ level: "warn", code: "REVISION", label: `Révision dans ${nb(left)} km` });
  }
  if (v.nextServiceDate && !out.some((a) => a.code === "REVISION")) {
    const d = days(v.nextServiceDate);
    if (d < 0) out.push({ level: "danger", code: "REVISION", label: `Révision en retard de ${-d} j` });
    else if (d <= 30) out.push({ level: "warn", code: "REVISION", label: `Révision dans ${d} j` });
  }
  if (v.ctDate) {
    const d = days(v.ctDate);
    if (d < 0) out.push({ level: "danger", code: "CT", label: `Contrôle technique dépassé (${-d} j)` });
    else if (d <= 60) out.push({ level: "warn", code: "CT", label: `Contrôle technique dans ${d} j` });
  }
  if (v.insuranceDate) {
    const d = days(v.insuranceDate);
    if (d < 0) out.push({ level: "danger", code: "ASSURANCE", label: `Assurance échue (${-d} j)` });
    else if (d <= 30) out.push({ level: "warn", code: "ASSURANCE", label: `Assurance à renouveler dans ${d} j` });
  }
  if (v.leaseEndDate) {
    const d = days(v.leaseEndDate);
    if (d < 0) out.push({ level: "danger", code: "LEASE", label: `Contrat de location terminé (${-d} j)` });
    else if (d <= 90) out.push({ level: "warn", code: "LEASE", label: `Fin de contrat dans ${d} j` });
  }
  if (v.leaseKm) {
    const left = v.leaseKm - v.currentKm;
    if (left < 0) out.push({ level: "danger", code: "LEASE_KM", label: `Kilométrage contractuel dépassé de ${nb(-left)} km` });
    else if (left <= 5000) out.push({ level: "warn", code: "LEASE_KM", label: `${nb(left)} km avant le kilométrage contractuel` });
  }
  if (lastKmAt && days(lastKmAt) < -45) out.push({ level: "info", code: "KM", label: `Dernier relevé km il y a ${-days(lastKmAt)} j` });
  return out;
}

export const ALERT_STYLE: Record<Alert["level"], string> = {
  danger: "bg-red-100 text-red-800",
  warn: "bg-amber-100 text-amber-900",
  info: "bg-slate-100 text-slate-600",
};
