/** Plaque d'immatriculation française (bande bleue « F »). */
export function Plate({ plate, size = "md" }: { plate: string; size?: "md" | "lg" }) {
  const big = size === "lg";
  return (
    <span className={`inline-flex items-stretch overflow-hidden rounded border-2 border-slate-800 bg-white font-mono font-bold tracking-wider text-slate-900 ${big ? "text-2xl" : "text-sm"}`}>
      <span className={`flex flex-col items-center justify-end bg-[#003399] text-white ${big ? "w-7 pb-0.5 text-sm" : "w-4 text-[9px]"}`}>F</span>
      <span className={big ? "px-3 py-1" : "px-1.5 py-0.5"}>{plate}</span>
      <span className={`bg-[#003399] ${big ? "w-7" : "w-4"}`} />
    </span>
  );
}
