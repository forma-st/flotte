"use client";
import { GroupedBars, HBars } from "./Charts";

const eur = (n: number) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(n);
const axis = (n: number) => `${new Intl.NumberFormat("fr-FR").format(n)} €`;

export function MonthlyCosts({ rows }: { rows: { label: string; cost: number }[] }) {
  return <GroupedBars rows={rows} series={[{ key: "cost", label: "Dépenses TTC" }]} format={eur} axisFormat={axis} first="Mois" />;
}
export function CostsByKind({ rows }: { rows: { label: string; value: number }[] }) {
  return <HBars rows={rows} format={eur} labelWidth="w-40" />;
}
