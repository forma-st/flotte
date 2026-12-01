"use server";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { audit, tempPassword } from "@/lib/security";
import { STAFF_ROLES } from "@/lib/permissions";
import { notify } from "@/lib/notify";

type Res = { ok?: string; error?: string; password?: string; email?: string } | null;
const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function createUser(_: Res, f: FormData): Promise<Res> {
  const admin = await requireAdmin();
  const email = s(f, "email").toLowerCase();
  const name = s(f, "name") || email;
  const role = STAFF_ROLES.includes(s(f, "role")) ? s(f, "role") : "CONDUCTEUR";
  if (!email) return { error: "E-mail requis." };
  if (await db.user.findUnique({ where: { email } })) return { error: "Cet e-mail est déjà utilisé." };
  const password = tempPassword();
  const u = await db.user.create({ data: { email, name, role, jobTitle: s(f, "jobTitle") || null, phone: s(f, "phone") || null, passwordHash: await bcrypt.hash(password, 10) } });
  await audit("USER_CREATE", { userId: admin.id, email: admin.email, detail: `${email} (${role})` });
  await notify([u.id], { type: "SYSTEM", title: `Bienvenue ${name.split(" ")[0]} !`, body: "Pensez à changer votre mot de passe dans Mon compte.", link: "/compte" }, admin.id);
  revalidatePath("/equipe");
  return { email, password };
}

export async function setUserRole(id: string, role: string) {
  const me = await requireAdmin();
  if (id === me.id || !STAFF_ROLES.includes(role)) return; // évite de se retirer ses propres droits
  const u = await db.user.update({ where: { id }, data: { role } });
  await audit("ROLE_CHANGE", { userId: me.id, email: me.email, detail: `${u.email} → ${role}` });
  revalidatePath("/equipe");
}

export async function setUserActive(id: string, active: boolean) {
  const me = await requireAdmin();
  if (id === me.id) return;
  const u = await db.user.update({ where: { id }, data: { active, ...(active ? {} : { sessionVersion: { increment: 1 } }) } });
  await audit("USER_ACTIVE", { userId: me.id, email: me.email, detail: `${u.email} ${active ? "réactivé" : "désactivé"}` });
  revalidatePath("/equipe");
}

export async function resetUserPassword(id: string): Promise<Res> {
  const me = await requireAdmin();
  const password = tempPassword();
  const u = await db.user.update({ where: { id }, data: { passwordHash: await bcrypt.hash(password, 10), sessionVersion: { increment: 1 } } });
  await audit("PASSWORD_RESET", { userId: me.id, email: me.email, detail: u.email });
  return { email: u.email, password };
}

export async function deleteUser(id: string) {
  const me = await requireAdmin();
  if (id === me.id) return;
  const u = await db.user.delete({ where: { id } });
  await audit("USER_DELETE", { userId: me.id, email: me.email, detail: u.email });
  revalidatePath("/equipe");
}
