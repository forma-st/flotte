"use server";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { createSession, requireStaff } from "@/lib/auth";
import { audit, passwordProblem } from "@/lib/security";

type Res = { ok?: string; error?: string } | null;
const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function updateProfile(_: Res, f: FormData): Promise<Res> {
  const u = await requireStaff();
  const name = s(f, "name");
  if (!name) return { error: "Le nom est obligatoire." };
  await db.user.update({ where: { id: u.id }, data: { name, phone: s(f, "phone") || null, jobTitle: s(f, "jobTitle") || null } });
  revalidatePath("/", "layout");
  return { ok: "Profil enregistré." };
}

export async function changePassword(_: Res, f: FormData): Promise<Res> {
  const u = await requireStaff();
  if (!(await bcrypt.compare(s(f, "current"), u.passwordHash))) return { error: "Mot de passe actuel incorrect." };
  const next = s(f, "next");
  const problem = passwordProblem(next, u.email);
  if (problem) return { error: problem };
  if (next !== s(f, "confirm")) return { error: "Les deux mots de passe ne correspondent pas." };
  // nouveau mot de passe : toutes les autres sessions sont fermées
  const updated = await db.user.update({ where: { id: u.id }, data: { passwordHash: await bcrypt.hash(next, 10), passwordChangedAt: new Date(), sessionVersion: { increment: 1 } } });
  await createSession(updated);
  await audit("PASSWORD_CHANGE", { userId: u.id, email: u.email });
  return { ok: "Mot de passe modifié. Vos autres appareils ont été déconnectés." };
}
