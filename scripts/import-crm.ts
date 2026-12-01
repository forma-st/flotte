/**
 * Reprise des données de la flotte depuis le CRM FORMAST (lecture seule sur la base du CRM).
 *
 *   CRM_DATABASE_URL="postgresql://…base du CRM…" npm run import:crm
 *   (ajouter -- --dry-run pour seulement compter)
 *
 * Reprend : véhicules, relevés et interventions, règles d'alerte et leurs déclenchements (pour ne pas
 * renvoyer les mêmes alertes), tâches de véhicule non terminées, et les personnes concernées
 * (conducteurs, auteurs des saisies, gestionnaires) avec leur mot de passe actuel.
 * Rôles : Administrateur → Administrateur, Responsable → Gestionnaire, autres → Conducteur.
 * La double authentification n'est pas reprise : chacun la réactive à sa première connexion.
 * Le script peut être relancé : ce qui existe déjà (même identifiant, même plaque, même e-mail) est ignoré.
 */
import { PrismaClient } from "@prisma/client";

const CRM_URL = process.env.CRM_DATABASE_URL;
if (!CRM_URL) { console.error("Définissez CRM_DATABASE_URL (adresse de la base du CRM)."); process.exit(1); }
const dry = process.argv.includes("--dry-run");
const crm = new PrismaClient({ datasourceUrl: CRM_URL });
const db = new PrismaClient();

type Row = Record<string, unknown>;
const q = (sql: string, ...p: unknown[]) => crm.$queryRawUnsafe<Row[]>(sql, ...p);
const ROLE: Record<string, string> = { ADMIN: "ADMIN", MANAGER: "GESTIONNAIRE" };

async function main() {
  const vehicles = await q(`SELECT * FROM "Vehicle"`);
  const logs = await q(`SELECT * FROM "VehicleLog"`);
  const rules = await q(`SELECT * FROM "FleetAlertRule"`).catch(() => [] as Row[]);
  const fires = await q(`SELECT * FROM "FleetAlertFire"`).catch(() => [] as Row[]);
  const tasks = await q(`SELECT * FROM "Task" WHERE "vehicleId" IS NOT NULL AND status <> 'FAIT'`).catch(() => [] as Row[]);
  const wanted = new Set<string>([...vehicles.map((v) => v.driverId), ...logs.map((l) => l.userId), ...tasks.flatMap((t) => [t.assigneeId, t.createdById])].filter(Boolean) as string[]);
  const users = await q(`SELECT id, email, name, role, active, phone, "jobTitle", "passwordHash" FROM "User" WHERE role <> 'CLIENT' AND (id = ANY($1) OR role IN ('ADMIN','MANAGER'))`, [...wanted]);
  console.log(`CRM : ${users.length} personne(s), ${vehicles.length} véhicule(s), ${logs.length} saisie(s), ${rules.length} règle(s), ${tasks.length} tâche(s) ouverte(s).`);
  if (dry) return;

  // personnes : par e-mail
  const userId = new Map<string, string>();
  let nUsers = 0;
  for (const u of users) {
    const email = String(u.email).toLowerCase();
    const found = await db.user.findUnique({ where: { email } });
    if (found) { userId.set(String(u.id), found.id); continue; }
    const c = await db.user.create({ data: { id: String(u.id), email, name: String(u.name), role: ROLE[String(u.role)] ?? "CONDUCTEUR", active: Boolean(u.active), phone: (u.phone as string) ?? null, jobTitle: (u.jobTitle as string) ?? null, passwordHash: String(u.passwordHash) } });
    userId.set(String(u.id), c.id); nUsers++;
  }
  const uid = (x: unknown) => (x ? userId.get(String(x)) ?? null : null);

  // véhicules : par immatriculation
  const vehicleId = new Map<string, string>();
  let nVeh = 0;
  for (const v of vehicles) {
    const found = await db.vehicle.findUnique({ where: { plate: String(v.plate) } });
    if (found) { vehicleId.set(String(v.id), found.id); continue; }
    const c = await db.vehicle.create({ data: {
      id: String(v.id), plate: String(v.plate), brand: v.brand as string | null, model: v.model as string | null, year: v.year as number | null, fuel: v.fuel as string | null,
      driverId: uid(v.driverId), currentKm: Number(v.currentKm ?? 0), serviceEveryKm: v.serviceEveryKm as number | null, nextServiceKm: v.nextServiceKm as number | null,
      nextServiceDate: v.nextServiceDate as Date | null, ctDate: v.ctDate as Date | null, insuranceDate: v.insuranceDate as Date | null,
      notes: v.notes as string | null, active: Boolean(v.active), createdAt: v.createdAt as Date,
    } });
    vehicleId.set(String(v.id), c.id); nVeh++;
  }
  const vid = (x: unknown) => vehicleId.get(String(x));

  let nLogs = 0;
  for (const l of logs) {
    const v = vid(l.vehicleId);
    if (!v || (await db.vehicleLog.findUnique({ where: { id: String(l.id) } }))) continue;
    await db.vehicleLog.create({ data: { id: String(l.id), vehicleId: v, kind: String(l.kind), date: l.date as Date, km: l.km as number | null, cost: l.cost as number | null, garage: l.garage as string | null, description: l.description as string | null, userId: uid(l.userId), createdAt: l.createdAt as Date } });
    nLogs++;
  }

  // règles : par nom ; les destinataires « membre précis » sont convertis vers le nouvel identifiant
  const ruleId = new Map<string, string>();
  let nRules = 0;
  for (const r of rules) {
    const found = await db.fleetAlertRule.findFirst({ where: { name: String(r.name) } });
    if (found) { ruleId.set(String(r.id), found.id); continue; }
    const actions = (JSON.parse(String(r.actions)) as { kind: string; assignTo?: string; to?: string[] }[]).map((a) => {
      const map = (w: string) => (w === "DRIVER" || w === "FLEET_MANAGERS" ? w : uid(w) ?? "FLEET_MANAGERS");
      return a.kind === "TASK" ? { ...a, assignTo: map(a.assignTo ?? "DRIVER") } : { ...a, to: (a.to ?? []).map(map) };
    });
    const c = await db.fleetAlertRule.create({ data: { name: String(r.name), active: Boolean(r.active), trigger: String(r.trigger), unit: String(r.unit), threshold: Number(r.threshold), logKind: r.logKind as string | null, minCost: r.minCost as number | null, actions: JSON.stringify(actions) } });
    ruleId.set(String(r.id), c.id); nRules++;
  }
  let nFires = 0;
  for (const f of fires) {
    const r = ruleId.get(String(f.ruleId)), v = vid(f.vehicleId);
    if (!r || !v) continue;
    const ok = await db.fleetAlertFire.createMany({ data: [{ ruleId: r, vehicleId: v, key: String(f.key), label: String(f.label), at: f.at as Date }], skipDuplicates: true });
    nFires += ok.count;
  }

  let nTasks = 0;
  for (const t of tasks) {
    const v = vid(t.vehicleId);
    if (!v || (await db.task.findUnique({ where: { id: String(t.id) } }))) continue;
    await db.task.create({ data: { id: String(t.id), title: String(t.title), description: t.description as string | null, type: String(t.type), status: String(t.status), priority: String(t.priority), dueDate: t.dueDate as Date | null, assigneeId: uid(t.assigneeId), createdById: uid(t.createdById), vehicleId: v, createdAt: t.createdAt as Date } });
    nTasks++;
  }
  await db.auditLog.create({ data: { action: "DATA_IMPORT", detail: `Import CRM : ${nVeh} véhicule(s), ${nLogs} saisie(s), ${nUsers} personne(s), ${nRules} règle(s), ${nTasks} tâche(s)` } });
  console.log(`Importé : ${nUsers} personne(s), ${nVeh} véhicule(s), ${nLogs} saisie(s), ${nRules} règle(s), ${nFires} déclenchement(s), ${nTasks} tâche(s).`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await crm.$disconnect(); await db.$disconnect(); });
