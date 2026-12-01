"use client";
import { useState, useTransition } from "react";
import { deleteFleetRule, saveFleetRule, toggleFleetRule } from "@/app/(app)/vehicules/alertes/actions";
import { LOG_KINDS, logKind } from "@/lib/fleet";
import { DEFAULT_TASK_TITLE, TRIGGERS, describeCondition, describeFleetAction, type FleetAction, type FleetRuleData, type Who } from "@/lib/fleetRules";

type Rule = FleetRuleData & { id: string };
type User = { id: string; name: string };
const logLabel = (k: string) => logKind(k).label;

export function FleetRulesManager({ rules, users }: { rules: Rule[]; users: User[] }) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [, start] = useTransition();
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-slate-600">
          Les règles sont vérifiées à chaque saisie (relevé, intervention, modification du véhicule), à l'ouverture du tableau de bord et chaque matin.
          Une même échéance ne déclenche la règle qu'une fois par véhicule.
        </p>
        {editing !== "new" && <button onClick={() => setEditing("new")} className="btn-primary">+ Nouvelle règle</button>}
      </div>
      {editing === "new" && <RuleEditor users={users} onDone={() => setEditing(null)} />}
      {TRIGGERS.map((t) => {
        const list = rules.filter((r) => r.trigger === t.id);
        if (!list.length) return null;
        return (
          <section key={t.id} className="space-y-2">
            <h2 className="text-sm font-semibold">{t.label}</h2>
            {list.map((r) =>
              editing === r.id ? <RuleEditor key={r.id} rule={r} users={users} onDone={() => setEditing(null)} /> : (
                <div key={r.id} className={`card p-4 ${r.active ? "" : "opacity-60"}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-medium">🔔 {r.name}</div>
                      <div className="text-sm text-slate-500">Quand : {describeCondition(r, logLabel)}</div>
                    </div>
                    <div className="flex items-center gap-3 text-sm">
                      <label className="flex items-center gap-2">
                        <input type="checkbox" checked={r.active} onChange={(e) => start(() => toggleFleetRule(r.id, e.target.checked))} className="h-4 w-4 accent-brand-600" />
                        {r.active ? "Active" : "Désactivée"}
                      </label>
                      <button onClick={() => setEditing(r.id)} className="text-link-600 hover:underline">Modifier</button>
                      <button onClick={() => confirm(`Supprimer la règle « ${r.name} » ?`) && start(() => deleteFleetRule(r.id))} className="text-slate-400 hover:text-brand-600">Supprimer</button>
                    </div>
                  </div>
                  <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm text-slate-600">
                    {r.actions.map((a, i) => <li key={i}>{describeFleetAction(a, users)}</li>)}
                  </ul>
                </div>
              ),
            )}
          </section>
        );
      })}
      {rules.length === 0 && editing !== "new" && <div className="card p-8 text-center text-sm text-slate-500">Aucune règle : aucune alerte automatique n'est envoyée.</div>}
    </div>
  );
}

function WhoSelect({ value, onChange, users, label }: { value: Who; onChange: (v: Who) => void; users: User[]; label: string }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className="input" aria-label={label}>
      <option value="DRIVER">Le conducteur du véhicule</option>
      <option value="FLEET_MANAGERS">Les gestionnaires de flotte</option>
      <optgroup label="Un membre de l'équipe">{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</optgroup>
    </select>
  );
}

function RuleEditor({ rule, users, onDone }: { rule?: Rule; users: User[]; onDone: () => void }) {
  const [r, setR] = useState<FleetRuleData>(rule ?? {
    name: "", active: true, trigger: "CT", unit: "DAYS", threshold: 30, logKind: "SINISTRE", minCost: null,
    actions: [{ kind: "TASK", assignTo: "DRIVER", title: DEFAULT_TASK_TITLE.CT, priority: "HAUTE", dueInDays: 7 }],
  });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = (p: Partial<FleetRuleData>) => setR((x) => ({ ...x, ...p }));
  const setAction = (i: number, a: FleetAction) => set({ actions: r.actions.map((x, j) => (j === i ? a : x)) });
  const trig = TRIGGERS.find((t) => t.id === r.trigger)!;
  const changeTrigger = (trigger: FleetRuleData["trigger"]) =>
    set({
      trigger, unit: "DAYS", threshold: trigger === "KM_STALE" ? 45 : trigger === "CT" ? 60 : trigger === "LEASE" ? 90 : 30,
      actions: r.actions.map((a) => (a.kind === "TASK" && Object.values(DEFAULT_TASK_TITLE).includes(a.title) ? { ...a, title: DEFAULT_TASK_TITLE[trigger] } : a)),
    });

  return (
    <div className="card space-y-4 border-l-4 border-l-link-600 p-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block sm:col-span-2"><span className="label">Nom de la règle</span>
          <input value={r.name} onChange={(e) => set({ name: e.target.value })} placeholder="Ex. : Contrôle technique à J-60" className="input" /></label>
        <label className="block"><span className="label">Déclencheur</span>
          <select value={r.trigger} onChange={(e) => changeTrigger(e.target.value as FleetRuleData["trigger"])} className="input">
            {TRIGGERS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
          <span className="mt-1 block text-xs text-slate-500">{trig.help}</span>
        </label>
        {r.trigger === "LOG" ? (
          <div className="grid grid-cols-2 gap-3">
            <label className="block"><span className="label">Type d'intervention</span>
              <select value={r.logKind ?? "ANY"} onChange={(e) => set({ logKind: e.target.value })} className="input">
                <option value="ANY">Tout type</option>
                {LOG_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
              </select></label>
            <label className="block"><span className="label">Coût minimum (€)</span>
              <input type="number" min={0} value={r.minCost ?? ""} onChange={(e) => set({ minCost: e.target.value ? Number(e.target.value) : null })} placeholder="Aucun" className="input" /></label>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <label className="block"><span className="label">{r.trigger === "KM_STALE" ? "Sans relevé depuis" : "Se déclenche à"}</span>
              <input type="number" min={0} value={r.threshold} onChange={(e) => set({ threshold: Number(e.target.value) })} className="input" /></label>
            <label className="block"><span className="label">&nbsp;</span>
              {r.trigger === "REVISION" ? (
                <select value={r.unit} onChange={(e) => set({ unit: e.target.value as "DAYS" | "KM", threshold: e.target.value === "KM" ? 1500 : 30 })} className="input">
                  <option value="DAYS">jours avant la date</option><option value="KM">km avant le kilométrage</option>
                </select>
              ) : <span className="flex h-10 items-center text-sm text-slate-600">{r.trigger === "KM_STALE" ? "jours" : "jours avant (0 = le jour même / dépassé)"}</span>}
            </label>
          </div>
        )}
      </div>

      <div className="space-y-3">
        <div className="text-sm font-semibold">Alors</div>
        {r.actions.map((a, i) => (
          <div key={i} className="relative rounded-lg border border-slate-200 bg-slate-50/60 p-3">
            <button type="button" onClick={() => set({ actions: r.actions.filter((_, j) => j !== i) })} className="absolute top-2 right-3 text-slate-400 hover:text-brand-600" aria-label="Retirer l'action">✕</button>
            {a.kind === "TASK" ? (
              <div className="grid gap-3 sm:grid-cols-4">
                <label className="block sm:col-span-4"><span className="label">✓ Créer la tâche</span>
                  <input value={a.title} onChange={(e) => setAction(i, { ...a, title: e.target.value })} className="input" />
                  <span className="mt-1 block text-xs text-slate-500">{"{plaque}"} = immatriculation, {"{alerte}"} = détail de l'alerte</span></label>
                <label className="block sm:col-span-2"><span className="label">Assignée à</span><WhoSelect value={a.assignTo} onChange={(v) => setAction(i, { ...a, assignTo: v })} users={users} label="Assignée à" /></label>
                <label className="block"><span className="label">Priorité</span>
                  <select value={a.priority} onChange={(e) => setAction(i, { ...a, priority: e.target.value as typeof a.priority })} className="input">
                    <option value="BASSE">Basse</option><option value="NORMALE">Normale</option><option value="HAUTE">Haute</option><option value="URGENTE">Urgente</option>
                  </select></label>
                <label className="block"><span className="label">Échéance (jours)</span>
                  <input type="number" min={0} value={a.dueInDays} onChange={(e) => setAction(i, { ...a, dueInDays: Number(e.target.value) })} className="input" /></label>
              </div>
            ) : (
              <div className="space-y-2">
                <span className="label">🔔 Envoyer une notification à</span>
                <div className="flex flex-wrap gap-2">
                  {a.to.map((w, k) => (
                    <div key={k} className="flex items-center gap-1">
                      <WhoSelect value={w} onChange={(v) => setAction(i, { ...a, to: a.to.map((x, j) => (j === k ? v : x)) })} users={users} label="Destinataire" />
                      {a.to.length > 1 && <button type="button" onClick={() => setAction(i, { ...a, to: a.to.filter((_, j) => j !== k) })} className="px-1 text-slate-400 hover:text-brand-600" aria-label="Retirer">✕</button>}
                    </div>
                  ))}
                  <button type="button" onClick={() => setAction(i, { ...a, to: [...a.to, "FLEET_MANAGERS"] })} className="text-sm text-link-600 hover:underline">+ destinataire</button>
                </div>
                <input value={a.message} onChange={(e) => setAction(i, { ...a, message: e.target.value })} placeholder="Message (facultatif) — ex. : Pensez à prendre rendez-vous au garage." className="input" />
              </div>
            )}
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => set({ actions: [...r.actions, { kind: "TASK", assignTo: "DRIVER", title: DEFAULT_TASK_TITLE[r.trigger], priority: "HAUTE", dueInDays: 7 }] })} className="btn-secondary">+ Tâche</button>
          <button type="button" onClick={() => set({ actions: [...r.actions, { kind: "NOTIFY", to: ["FLEET_MANAGERS"], message: "" }] })} className="btn-secondary">+ Notification</button>
        </div>
      </div>

      {error && <p className="text-sm text-brand-600">{error}</p>}
      <div className="flex gap-2">
        <button type="button" disabled={pending} onClick={() => start(async () => { const res = await saveFleetRule(rule?.id ?? null, r); if (res.error) setError(res.error); else onDone(); })} className="btn-primary">{pending ? "…" : "Enregistrer"}</button>
        <button type="button" onClick={onDone} className="btn-secondary">Annuler</button>
      </div>
    </div>
  );
}
