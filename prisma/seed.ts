/** Données de démonstration (base vide uniquement) : npm run db:seed */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const db = new PrismaClient();
const DAY = 864e5;
const at = (days: number) => new Date(Date.now() + days * DAY);

async function main() {
  if (await db.user.count()) { console.log("Base déjà initialisée."); return; }
  const hash = (p: string) => bcrypt.hash(p, 10);
  await db.user.create({ data: { email: "admin@exemple.fr", name: "Admin Démo", role: "ADMIN", passwordHash: await hash("admin1234") } });
  await db.user.create({ data: { email: "gestion@exemple.fr", name: "Julie Martin", role: "GESTIONNAIRE", jobTitle: "Assistante de direction", passwordHash: await hash("gestion1234") } });
  const marc = await db.user.create({ data: { email: "marc@exemple.fr", name: "Marc Dupuis", role: "CONDUCTEUR", jobTitle: "Formateur", phone: "06 12 34 56 78", passwordHash: await hash("marc12345") } });

  const kangoo = await db.vehicle.create({ data: {
    plate: "GH-482-KL", brand: "Renault", model: "Kangoo", year: 2021, fuel: "DIESEL", driverId: marc.id, site: "Méry-sur-Oise",
    currentKm: 87450, serviceEveryKm: 30000, nextServiceKm: 88000, nextServiceDate: at(120), ctDate: at(25), insuranceDate: at(110),
    ownership: "LLD", leaseCompany: "Arval", leaseEndDate: at(75), leaseKm: 120000,
  } });
  const clio = await db.vehicle.create({ data: {
    plate: "FT-120-AZ", brand: "Peugeot", model: "208", year: 2023, fuel: "ESSENCE", site: "Méry-sur-Oise",
    currentKm: 31200, serviceEveryKm: 20000, nextServiceKm: 45000, nextServiceDate: at(200), ctDate: at(700), insuranceDate: at(200), ownership: "ACHAT",
  } });
  await db.vehicleLog.createMany({ data: [
    { vehicleId: kangoo.id, kind: "KM", date: at(-60), km: 85100 },
    { vehicleId: kangoo.id, kind: "REVISION", date: at(-200), km: 58000, cost: 389.9, garage: "Garage du Centre", description: "Vidange, filtres" },
    { vehicleId: kangoo.id, kind: "PNEUS", date: at(-90), km: 83000, cost: 512, garage: "Point S", description: "4 pneus été" },
    { vehicleId: kangoo.id, kind: "KM", date: at(-2), km: 87450 },
    { vehicleId: clio.id, kind: "KM", date: at(-60), km: 31200 },
    { vehicleId: clio.id, kind: "CARBURANT", date: at(-20), cost: 74.5, description: "Plein" },
  ] });
  console.log("Démo : admin@exemple.fr / admin1234 · gestion@exemple.fr / gestion1234 · marc@exemple.fr / marc12345");
}

main().finally(() => db.$disconnect());
