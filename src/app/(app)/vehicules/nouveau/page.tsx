import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { pagePerm } from "@/lib/permissions";
import { VehicleForm } from "@/components/VehicleForm";
import { Back, PageHeader } from "@/components/ui";
import { saveVehicle } from "../actions";

export const metadata = { title: "Nouveau véhicule" };

export default async function NewVehicle() {
  await pagePerm(await requireStaff(), "canManageFleet");
  const users = await db.user.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } });
  return (
    <div className="max-w-3xl">
      <Back href="/vehicules">Flotte</Back>
      <PageHeader title="Ajouter un véhicule" />
      <VehicleForm action={saveVehicle.bind(null, null)} users={users} />
    </div>
  );
}
