"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { ForbiddenError, permsFor, requirePerm } from "@/lib/permissions";
import { normalizePlate, vehicleWhere } from "@/lib/fleet";
import { runFleetRules } from "@/lib/fleetAlerts";
import { parseDay } from "@/lib/tasks";
import { audit } from "@/lib/security";

type Res = { error?: string; ok?: string } | null;
const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const int = (f: FormData, k: string) => { const v = s(f, k).replace(/\s/g, ""); return v ? Math.max(0, Math.round(Number(v))) || 0 : null; };
const day = (f: FormData, k: string) => parseDay(s(f, k) || null);

async function visibleVehicle(user: User, id: string) {
  const v = await db.vehicle.findFirst({ where: { id, ...vehicleWhere(user, await permsFor(user)) } });
  if (!v) throw new ForbiddenError("accéder à ce véhicule");
  return v;
}

function vehicleData(f: FormData) {
  const every = int(f, "serviceEveryKm");
  return {
    plate: normalizePlate(s(f, "plate")),
    brand: s(f, "brand") || null,
    model: s(f, "model") || null,
    year: int(f, "year"),
    fuel: s(f, "fuel") || null,
    driverId: s(f, "driverId") || null,
    currentKm: int(f, "currentKm") ?? 0,
    serviceEveryKm: every,
    nextServiceKm: int(f, "nextServiceKm"),
    nextServiceDate: day(f, "nextServiceDate"),
    ctDate: day(f, "ctDate"),
    insuranceDate: day(f, "insuranceDate"),
    notes: s(f, "notes") || null,
    vin: s(f, "vin").toUpperCase().replace(/\s/g, "") || null,
    site: s(f, "site") || null,
    fuelCard: s(f, "fuelCard") || null,
    ownership: s(f, "ownership") || null,
    leaseCompany: s(f, "leaseCompany") || null,
    leaseEndDate: day(f, "leaseEndDate"),
    leaseKm: int(f, "leaseKm"),
  };
}

export async function saveVehicle(id: string | null, _: Res, f: FormData): Promise<Res> {
  const user = await requireStaff();
  try { await requirePerm(user, "canManageFleet", "gérer la flotte"); } catch (e) { return { error: (e as Error).message }; }
  const data = vehicleData(f);
  if (data.plate.length < 4) return { error: "Immatriculation invalide." };
  const clash = await db.vehicle.findFirst({ where: { plate: data.plate, ...(id ? { NOT: { id } } : {}) } });
  if (clash) return { error: `Le véhicule ${data.plate} existe déjà.` };
  const v = id ? await db.vehicle.update({ where: { id }, data }) : await db.vehicle.create({ data });
  if (!id && v.currentKm) await db.vehicleLog.create({ data: { vehicleId: v.id, kind: "KM", date: new Date(), km: v.currentKm, userId: user.id, description: "Kilométrage initial" } });
  await runFleetRules(v, { actorId: user.id });
  revalidatePath("/vehicules");
  redirect(`/vehicules/${v.id}`);
}

export async function deleteVehicle(id: string) {
  const user = await requireStaff();
  await requirePerm(user, "canManageFleet", "gérer la flotte");
  const v = await db.vehicle.delete({ where: { id } });
  await audit("VEHICLE_DELETE", { userId: user.id, email: user.email, detail: v.plate });
  revalidatePath("/vehicules");
  redirect("/vehicules");
}

export async function setVehicleActive(id: string, active: boolean) {
  const user = await requireStaff();
  await requirePerm(user, "canManageFleet", "gérer la flotte");
  await db.vehicle.update({ where: { id }, data: { active } });
  revalidatePath(`/vehicules/${id}`);
  revalidatePath("/vehicules");
}

/** Ajoute une intervention ou un relevé ; met à jour kilométrage et échéances ; crée une tâche si une échéance approche. */
export async function addVehicleLog(vehicleId: string, _: Res, f: FormData): Promise<Res> {
  const user = await requireStaff();
  let v;
  try { v = await visibleVehicle(user, vehicleId); } catch (e) { return { error: (e as Error).message }; }
  const kind = s(f, "kind") || "KM";
  const date = day(f, "date") ?? new Date();
  const km = int(f, "km");
  const costRaw = s(f, "cost").replace(",", ".").replace(/\s/g, "");
  const cost = costRaw ? Number(costRaw) : null;
  if (cost != null && (isNaN(cost) || cost < 0)) return { error: "Coût invalide." };
  if (kind === "KM" && km == null) return { error: "Indiquez le kilométrage." };
  if (km != null && km < v.currentKm - 50 && kind === "KM") return { error: `Kilométrage inférieur au dernier relevé (${v.currentKm} km). Vérifiez la saisie.` };

  const log = await db.vehicleLog.create({ data: { vehicleId, kind, date, km, cost, garage: s(f, "garage") || null, description: s(f, "description") || null, userId: user.id } });

  const upd: Record<string, unknown> = {};
  if (km != null && km > v.currentKm) upd.currentKm = km;
  if (kind === "REVISION") {
    const base = km ?? v.currentKm;
    upd.nextServiceKm = int(f, "nextServiceKm") ?? (v.serviceEveryKm ? base + v.serviceEveryKm : null);
    upd.nextServiceDate = day(f, "nextServiceDate") ?? new Date(date.getTime() + 365 * 864e5);
  }
  if (kind === "CT") upd.ctDate = day(f, "nextCtDate") ?? new Date(date.getTime() + 2 * 365 * 864e5);
  const after = Object.keys(upd).length ? await db.vehicle.update({ where: { id: vehicleId }, data: upd }) : v;

  // règles d'alerte : échéances qui approchent et intervention saisie (sans doublon)
  await runFleetRules(after, { actorId: user.id, log });
  revalidatePath(`/vehicules/${vehicleId}`);
  revalidatePath("/vehicules");
  revalidatePath("/");
  return { ok: kind === "KM" ? "Relevé enregistré." : "Intervention enregistrée." };
}

export async function deleteVehicleLog(id: string) {
  const user = await requireStaff();
  await requirePerm(user, "canManageFleet", "gérer la flotte");
  const l = await db.vehicleLog.delete({ where: { id } });
  revalidatePath(`/vehicules/${l.vehicleId}`);
}
