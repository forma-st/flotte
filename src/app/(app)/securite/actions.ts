"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireAdmin, revokeSessions } from "@/lib/auth";
import { audit } from "@/lib/security";

type Res = { ok?: string; error?: string } | null;

/* ---------- Sécurité (administrateur) ---------- */

export async function saveSecurityPolicy(_: Res, f: FormData): Promise<Res> {
  const me = await requireAdmin();
  const roles = f.getAll("roles").map(String).filter((r) => ["ADMIN", "GESTIONNAIRE", "CONDUCTEUR"].includes(r));
  await db.setting.upsert({ where: { key: "security.require2fa" }, create: { key: "security.require2fa", value: JSON.stringify(roles) }, update: { value: JSON.stringify(roles) } });
  await audit("POLICY_CHANGE", { userId: me.id, email: me.email, detail: `double authentification obligatoire : ${roles.join(", ") || "aucun rôle"}` });
  revalidatePath("/securite");
  return { ok: "Politique enregistrée." };
}

/** Réinitialise la double authentification d'un membre (téléphone perdu) et ferme ses sessions. */
export async function resetUserTotp(id: string) {
  const me = await requireAdmin();
  const u = await db.user.update({ where: { id }, data: { totpEnabled: false, totpSecret: null, totpLastStep: null, recoveryCodes: null, sessionVersion: { increment: 1 } } });
  await audit("TOTP_RESET", { userId: me.id, email: me.email, detail: u.email });
  revalidatePath("/securite");
}

export async function revokeUserSessions(id: string) {
  const me = await requireAdmin();
  const u = await revokeSessions(id);
  await audit("SESSIONS_REVOKED", { userId: me.id, email: me.email, detail: u.email });
  revalidatePath("/securite");
}
