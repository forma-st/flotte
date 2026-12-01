import { redirect } from "next/navigation";
import { after } from "next/server";
import { requireStaff } from "@/lib/auth";
import { dailyMaintenance, required2faRoles } from "@/lib/security";
import { permsFor, roleLabel } from "@/lib/permissions";
import { badgesFor } from "@/lib/badges";
import { Sidebar } from "@/components/Sidebar";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireStaff();
  // double authentification obligatoire pour certains rôles : configuration imposée avant tout accès
  if (!user.totpEnabled && (await required2faRoles()).includes(user.role)) redirect("/deux-facteurs");
  after(dailyMaintenance);
  const p = await permsFor(user);
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <Sidebar user={{ name: user.name, roleLabel: roleLabel(user.role) }} badges={await badgesFor(user.id)} show={{ manage: p.canManageFleet, team: p.canManageTeam }} />
      <main className="min-w-0 flex-1 px-4 py-6 md:px-8 md:py-8">{children}</main>
    </div>
  );
}
