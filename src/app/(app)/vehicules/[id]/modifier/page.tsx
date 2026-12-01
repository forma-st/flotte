import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { pagePerm } from "@/lib/permissions";
import { VehicleForm } from "@/components/VehicleForm";
import { Back, PageHeader } from "@/components/ui";
import { saveVehicle } from "../../actions";

export const metadata = { title: "Modifier le véhicule" };

export default async function EditVehicle({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await pagePerm(await requireStaff(), "canManageFleet");
  const [v, users] = await Promise.all([
    db.vehicle.findUnique({ where: { id } }),
    db.user.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  if (!v) notFound();
  return (
    <div className="max-w-3xl">
      <Back href={`/vehicules/${id}`}>{v.plate}</Back>
      <PageHeader title="Modifier le véhicule" />
      <VehicleForm action={saveVehicle.bind(null, id)} v={v} users={users} />
    </div>
  );
}
