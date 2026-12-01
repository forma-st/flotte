import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { roleLabel } from "@/lib/permissions";
import { ResultForm } from "@/components/ResultForm";
import { Card, Field, PageHeader } from "@/components/ui";
import { changePassword, updateProfile } from "./actions";

export const metadata = { title: "Mon compte" };

export default async function Account() {
  const u = await requireStaff();
  return (
    <div className="max-w-5xl">
      <PageHeader title="Mon compte" subtitle={<>E-mail : {u.email} · Rôle : {roleLabel(u.role)} · <Link href="/securite" className="text-link-600 hover:underline">Sécurité et double authentification →</Link></>} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Mon profil">
          <ResultForm action={updateProfile} submit="Enregistrer">
            <Field label="Nom"><input name="name" defaultValue={u.name} required className="input" /></Field>
            <Field label="Fonction"><input name="jobTitle" defaultValue={u.jobTitle ?? ""} placeholder="Formateur, assistante…" className="input" /></Field>
            <Field label="Téléphone"><input name="phone" defaultValue={u.phone ?? ""} className="input" /></Field>
          </ResultForm>
        </Card>
        <Card title="Mot de passe">
          <ResultForm action={changePassword} submit="Changer le mot de passe">
            <Field label="Mot de passe actuel"><input name="current" type="password" required className="input" autoComplete="current-password" /></Field>
            <Field label="Nouveau mot de passe (10 caractères min.)"><input name="next" type="password" minLength={10} required className="input" autoComplete="new-password" /></Field>
            <Field label="Confirmer"><input name="confirm" type="password" minLength={10} required className="input" autoComplete="new-password" /></Field>
          </ResultForm>
        </Card>
      </div>
    </div>
  );
}
