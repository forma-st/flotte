import Link from "next/link";
import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import { vehicleAlerts } from "@/lib/fleet";
import { syncFleetAlerts } from "@/lib/fleetAlerts";
import type { Perms } from "@/lib/permissions";
import { Plate } from "./Plate";

/** Bandeau du tableau de bord : véhicules avec une échéance proche ou dépassée. */
export async function FleetAlertBanner({ user, perms }: { user: User; perms: Perms }) {
  const all = perms.canManageFleet || perms.fleetScope === "all";
  await syncFleetAlerts();
  const vehicles = await db.vehicle.findMany({
    where: { active: true, ...(all ? {} : { driverId: user.id }) },
    include: { logs: { where: { kind: "KM" }, orderBy: { date: "desc" }, take: 1, select: { date: true } } },
    orderBy: { plate: "asc" },
  });
  const rows = vehicles
    .map((v) => ({ v, alerts: vehicleAlerts(v, v.logs[0]?.date).filter((a) => a.level !== "info" || !all) }))
    .filter((r) => r.alerts.length);
  if (!rows.length) return null;
  const danger = rows.some((r) => r.alerts.some((a) => a.level === "danger"));
  return (
    <section className={`rounded-xl border p-4 ${danger ? "border-red-200 bg-red-50" : "border-amber-200 bg-amber-50"}`} aria-label="Alertes de la flotte">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className={`font-semibold ${danger ? "text-red-900" : "text-amber-900"}`}>
          🚗 Suivi de flotte : {rows.length} véhicule{rows.length > 1 ? "s" : ""} {all ? "demande" : "à surveiller"}{rows.length > 1 && all ? "nt" : ""}{all ? " une action" : ""}
        </h2>
        <Link href="/vehicules" className="text-sm font-medium text-link-600 hover:underline">Voir la flotte →</Link>
      </div>
      <ul className="flex flex-wrap gap-2">
        {rows.map(({ v, alerts }) => (
          <li key={v.id}>
            <Link href={`/vehicules/${v.id}`} className="flex flex-wrap items-center gap-2 rounded-lg border border-white/60 bg-white px-3 py-2 text-sm shadow-sm hover:border-link-500">
              <Plate plate={v.plate} />
              {alerts.map((a) => (
                <span key={a.code} className={`font-medium ${a.level === "danger" ? "text-red-700" : a.level === "warn" ? "text-amber-800" : "text-slate-600"}`}>
                  {a.level === "danger" ? "⚠ " : ""}{a.label}
                </span>
              ))}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
