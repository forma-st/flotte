import { currentUser } from "@/lib/auth";
import { permsFor } from "@/lib/permissions";
import { costLogs, periodRange } from "@/lib/costs";
import { logKind } from "@/lib/fleet";
import { audit } from "@/lib/security";

// neutralise les formules (injection CSV dans Excel) puis échappe les guillemets
const esc = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? "'" + v : v).replace(/"/g, '""')}"`;
const num = (n: number | null) => (n == null ? "" : String(n).replace(".", ","));

export async function GET(req: Request) {
  const u = await currentUser();
  if (!u) return new Response("Non connecté", { status: 401 });
  if (!(await permsFor(u)).canManageFleet) return new Response("Accès refusé", { status: 403 });
  const url = new URL(req.url);
  const range = periodRange(url.searchParams.get("periode") ?? undefined);
  const logs = await costLogs(range.from, range.to, url.searchParams.get("vehicule") || undefined);
  const rows = [
    ["Date", "Immatriculation", "Véhicule", "Site", "Type", "Kilométrage", "Garage", "Détail", "Montant TTC", "Saisi par"],
    ...logs.filter((l) => l.kind !== "KM").map((l) => [
      l.date.toISOString().slice(0, 10), l.vehicle.plate, [l.vehicle.brand, l.vehicle.model].filter(Boolean).join(" "), l.vehicle.site ?? "",
      logKind(l.kind).label, num(l.km), l.garage ?? "", l.description ?? "", num(l.cost), l.user?.name ?? "",
    ]),
  ];
  await audit("COST_EXPORT", { userId: u.id, email: u.email, detail: range.label });
  const csv = "﻿" + rows.map((r) => r.map((c) => esc(String(c))).join(";")).join("\n");
  return new Response(csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="depenses-flotte-${range.year ?? "12-mois"}.csv"`, "Cache-Control": "no-store" },
  });
}
