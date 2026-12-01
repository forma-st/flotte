/**
 * Données de départ, exécutées à chaque déploiement (idempotentes) :
 * règles d'alerte par défaut, à adapter ensuite dans « Règles d'alerte ».
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  if (!(await db.setting.findUnique({ where: { key: "fleet.defaultRules.v1" } }))) {
    const task = (title: string, assignTo: string, priority: string, dueInDays: number) => ({ kind: "TASK", assignTo, title, priority, dueInDays });
    const note = (to: string[], message = "") => ({ kind: "NOTIFY", to, message });
    const rules = [
      { name: "Révision à prévoir (kilométrage)", trigger: "REVISION", unit: "KM", threshold: 1500, actions: [task("Planifier la révision — {plaque}", "DRIVER", "HAUTE", 7), note(["FLEET_MANAGERS"])] },
      { name: "Révision à prévoir (date)", trigger: "REVISION", unit: "DAYS", threshold: 30, actions: [task("Planifier la révision — {plaque}", "DRIVER", "HAUTE", 7), note(["FLEET_MANAGERS"])] },
      { name: "Contrôle technique à J-60", trigger: "CT", unit: "DAYS", threshold: 60, actions: [task("Planifier le contrôle technique — {plaque}", "DRIVER", "HAUTE", 14), note(["FLEET_MANAGERS"])] },
      { name: "Contrôle technique dépassé", trigger: "CT", unit: "DAYS", threshold: 0, actions: [note(["DRIVER", "FLEET_MANAGERS"], "Le véhicule ne doit plus circuler sans contrôle technique valide.")] },
      { name: "Assurance à renouveler", trigger: "ASSURANCE", unit: "DAYS", threshold: 30, actions: [task("Renouveler l'assurance — {plaque}", "FLEET_MANAGERS", "HAUTE", 7)] },
      { name: "Fin de contrat de location à J-90", trigger: "LEASE", unit: "DAYS", threshold: 90, actions: [task("Préparer la fin de contrat — {plaque}", "FLEET_MANAGERS", "NORMALE", 30), note(["DRIVER"], "Le contrat de location de votre véhicule arrive à échéance.")] },
      { name: "Relevé kilométrique oublié", trigger: "KM_STALE", unit: "DAYS", threshold: 45, actions: [note(["DRIVER"], "Merci de saisir le kilométrage du véhicule.")] },
      { name: "Sinistre déclaré", trigger: "LOG", unit: "DAYS", threshold: 0, logKind: "SINISTRE", actions: [note(["FLEET_MANAGERS"]), task("Déclarer le sinistre à l'assurance — {plaque}", "FLEET_MANAGERS", "URGENTE", 2)] },
    ];
    if (!(await db.fleetAlertRule.count()))
      for (const r of rules) await db.fleetAlertRule.create({ data: { ...r, actions: JSON.stringify(r.actions) } });
    await db.setting.create({ data: { key: "fleet.defaultRules.v1", value: "1" } });
    console.log("Règles d'alerte par défaut créées.");
  }
}

main()
  .catch((e) => { console.error("Migration de données :", e); process.exit(1); })
  .finally(() => db.$disconnect());
