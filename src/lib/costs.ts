import type { Prisma } from "@prisma/client";
import { db } from "./db";

/** Période : une année civile, ou les 12 derniers mois. */
export function periodRange(p?: string) {
  const y = Number(p);
  if (y > 2000 && y < 2100) return { from: new Date(Date.UTC(y, 0, 1)), to: new Date(Date.UTC(y + 1, 0, 1)), label: String(y), year: y };
  const to = new Date();
  const from = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth() - 11, 1));
  return { from, to: new Date(to.getTime() + 864e5), label: "12 derniers mois", year: null };
}

export async function costLogs(from: Date, to: Date, vehicleId?: string) {
  const where: Prisma.VehicleLogWhereInput = { date: { gte: from, lt: to }, ...(vehicleId ? { vehicleId } : {}) };
  return db.vehicleLog.findMany({ where, include: { vehicle: { select: { id: true, plate: true, brand: true, model: true, site: true } }, user: { select: { name: true } } }, orderBy: [{ date: "asc" }, { createdAt: "asc" }] });
}
