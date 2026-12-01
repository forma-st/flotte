import { syncFleetAlerts } from "@/lib/fleetAlerts";
import { dailyMaintenance } from "@/lib/security";

/**
 * Tâche planifiée quotidienne (Vercel Cron, voir vercel.json) : alertes de la flotte et purge RGPD.
 * Vercel envoie « Authorization: Bearer <CRON_SECRET> » si la variable CRON_SECRET est définie.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Non autorisé", { status: 401 });
  await syncFleetAlerts(true);
  await dailyMaintenance();
  return Response.json({ ok: true, at: new Date().toISOString() });
}
