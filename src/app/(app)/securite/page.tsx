import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { ROLES, roleLabel } from "@/lib/permissions";
import { AUDIT_LABELS, required2faRoles } from "@/lib/security";
import { ResultForm } from "@/components/ResultForm";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Badge, Card } from "@/components/ui";
import { resetUserTotp, revokeUserSessions, saveSecurityPolicy } from "./actions";
import { DisableTotpForm, RegenerateCodes, RevokeAllButton } from "./Controls";

export const metadata = { title: "Sécurité" };

const fmt = (d: Date) => d.toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" });
const ALERTS = ["LOGIN_FAIL", "LOGIN_LOCKED", "LOGIN_2FA_FAIL", "RATE_LIMIT", "TOTP_RESET", "RECOVERY_USED"];

export default async function Security({ searchParams }: { searchParams: Promise<{ action?: string; page?: string }> }) {
  const u = await requireStaff();
  const admin = u.role === "ADMIN";
  const required = await required2faRoles();
  const mandatory = required.includes(u.role);
  const recoveryLeft = u.recoveryCodes ? (JSON.parse(u.recoveryCodes) as string[]).length : 0;

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Double authentification">
          {u.totpEnabled ? (
            <div className="space-y-4">
              <p className="text-sm"><Badge className="bg-emerald-50 text-emerald-700">Activée</Badge> <span className="ml-2 text-slate-600">Un code de votre application d'authentification est demandé à chaque connexion.</span></p>
              <p className="text-sm text-slate-600">Codes de secours restants : <b className={recoveryLeft <= 2 ? "text-brand-600" : ""}>{recoveryLeft}</b></p>
              <RegenerateCodes />
              {mandatory ? <p className="text-xs text-slate-500">Obligatoire pour le rôle {roleLabel(u.role)} : elle ne peut pas être désactivée.</p> : <DisableTotpForm />}
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm"><Badge className="bg-amber-50 text-amber-700">Désactivée</Badge></p>
              <p className="text-sm text-slate-600">Protégez votre compte même si votre mot de passe est découvert : un code à 6 chiffres (Google Authenticator, Microsoft Authenticator…) sera demandé à la connexion.</p>
              <Link href="/deux-facteurs?retour=/securite" className="btn-primary">Activer</Link>
            </div>
          )}
        </Card>
        <Card title="Sessions">
          <div className="space-y-3 text-sm text-slate-600">
            <p>Dernière connexion : {u.lastLoginAt ? fmt(u.lastLoginAt) : "—"}</p>
            <p>Une session dure 7 jours. En cas de doute (ordinateur perdu, poste partagé), déconnectez tous vos appareils : celui-ci reste connecté.</p>
            <RevokeAllButton />
          </div>
        </Card>
      </div>
      {admin && <AdminSection required={required} meId={u.id} searchParams={await searchParams} />}
    </div>
  );
}

async function AdminSection({ required, meId, searchParams }: { required: string[]; meId: string; searchParams: { action?: string; page?: string } }) {
  const filter = searchParams.action === "alertes" ? { action: { in: ALERTS } } : searchParams.action ? { action: searchParams.action } : {};
  const page = Math.max(0, Number(searchParams.page) || 0);
  const PER = 50;
  const [team, logs, total, alerts24h] = await Promise.all([
    db.user.findMany({ where: {}, orderBy: { name: "asc" }, select: { id: true, name: true, email: true, role: true, active: true, totpEnabled: true, lastLoginAt: true } }),
    db.auditLog.findMany({ where: filter, orderBy: { at: "desc" }, skip: page * PER, take: PER }),
    db.auditLog.count({ where: filter }),
    db.auditLog.count({ where: { action: { in: ALERTS }, at: { gte: new Date(Date.now() - 864e5) } } }),
  ]);
  const link = (action?: string, p = 0) => `/securite?${new URLSearchParams({ ...(action ? { action } : {}), ...(p ? { page: String(p) } : {}) })}`;

  return (
    <>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Politique de l'équipe">
          <ResultForm action={saveSecurityPolicy} submit="Enregistrer">
            <p className="text-sm text-slate-600">Double authentification obligatoire pour :</p>
            <div className="space-y-1">
              {ROLES.map((r) => (
                <label key={r.id} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="roles" value={r.id} defaultChecked={required.includes(r.id)} /> {r.label}
                </label>
              ))}
            </div>
            <p className="text-xs text-slate-500">Les personnes concernées devront l'activer à leur prochaine visite. Conseillé : au minimum Administrateur et Responsable.</p>
          </ResultForm>
        </Card>
        <Card title="Équipe">
          <ul className="divide-y divide-slate-100 text-sm">
            {team.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-2 py-2">
                <span className="min-w-0 flex-1">
                  <span className={m.active ? "font-medium" : "font-medium text-slate-400 line-through"}>{m.name}</span>{" "}
                  <span className="text-xs text-slate-500">{roleLabel(m.role)} · {m.lastLoginAt ? `vu ${fmt(m.lastLoginAt)}` : "jamais connecté"}</span>
                </span>
                {m.totpEnabled ? <Badge className="bg-emerald-50 text-emerald-700">2FA</Badge> : <Badge className={required.includes(m.role) ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-500"}>sans 2FA</Badge>}
                {m.id !== meId && (
                  <>
                    {m.totpEnabled && (
                      <ConfirmButton action={resetUserTotp.bind(null, m.id)} label="Réinitialiser 2FA" className="text-xs text-link-600 hover:underline" title={`Réinitialiser la double authentification de ${m.name} ?`}
                        message="À utiliser si le téléphone a été perdu. La personne est déconnectée partout et devra configurer à nouveau son application." confirmLabel="Réinitialiser" />
                    )}
                    <ConfirmButton action={revokeUserSessions.bind(null, m.id)} label="Déconnecter" className="text-xs text-link-600 hover:underline" title={`Déconnecter ${m.name} ?`}
                      message="Toutes ses sessions ouvertes sont fermées immédiatement. Son compte reste actif." confirmLabel="Déconnecter" />
                  </>
                )}
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <Card title="Journal de sécurité">
        <div className="mb-3 flex flex-wrap gap-2 text-sm">
          <Link href={link()} className={!searchParams.action ? "font-semibold text-ink" : "text-link-600 hover:underline"}>Tout</Link>
          <Link href={link("alertes")} className={searchParams.action === "alertes" ? "font-semibold text-ink" : "text-link-600 hover:underline"}>Alertes{alerts24h ? ` (${alerts24h} sur 24 h)` : ""}</Link>
          {["LOGIN_OK", "LOGIN_FAIL", "PASSWORD_CHANGE", "ROLE_CHANGE", "VEHICLE_DELETE", "COST_EXPORT"].map((a) => (
            <Link key={a} href={link(a)} className={searchParams.action === a ? "font-semibold text-ink" : "text-link-600 hover:underline"}>{AUDIT_LABELS[a]}</Link>
          ))}
        </div>
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th>Date</th><th>Événement</th><th>Compte</th><th>Détail</th><th>Adresse IP</th></tr></thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="whitespace-nowrap">{fmt(l.at)}</td>
                  <td className={ALERTS.includes(l.action) ? "text-brand-600" : ""}>{AUDIT_LABELS[l.action] ?? l.action}</td>
                  <td>{l.email ?? "—"}</td>
                  <td className="max-w-xs truncate" title={l.detail ?? ""}>{l.detail ?? ""}</td>
                  <td className="font-mono text-xs" title={l.userAgent ?? ""}>{l.ip}</td>
                </tr>
              ))}
              {!logs.length && <tr><td colSpan={5} className="text-center text-slate-400">Aucun événement</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex items-center justify-between text-sm text-slate-500">
          <span>{total} événement{total > 1 ? "s" : ""} · conservés 12 mois</span>
          <span className="flex gap-3">
            {page > 0 && <Link href={link(searchParams.action, page - 1)} className="text-link-600 hover:underline">← Plus récents</Link>}
            {(page + 1) * PER < total && <Link href={link(searchParams.action, page + 1)} className="text-link-600 hover:underline">Plus anciens →</Link>}
          </span>
        </div>
      </Card>
    </>
  );
}
