import { cx } from "@/components/ui";
import type { Groep, Thema } from "@/lib/tevredenheid";

/** Kleur volgt de score, maar het cijfer staat er altijd bij: kleur zegt het nooit alleen. */
export function scoreKleur(v: number | null | undefined) {
  if (v == null) return "bg-slate-50 text-slate-400";
  if (v >= 4) return "bg-emerald-100 text-emerald-900";
  if (v >= 3.5) return "bg-emerald-50 text-emerald-800";
  if (v >= 3) return "bg-amber-50 text-amber-900";
  return "bg-rose-100 text-rose-900";
}
export function enpsKleur(v: number | null) {
  if (v == null) return "text-slate-400";
  return v >= 20 ? "text-emerald-700" : v >= 0 ? "text-amber-700" : "text-rose-700";
}
const fmt = (v: number | null | undefined) => (v == null ? "–" : v.toFixed(1).replace(".", ","));

export function Heatmap({ themas, rijen, vorige }: { themas: Thema[]; rijen: Groep[]; vorige?: Groep }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] border-separate border-spacing-1 text-sm">
        <thead>
          <tr className="text-left text-[11px] uppercase tracking-wide text-muted">
            <th className="px-2 py-1 font-semibold">Groep</th><th className="px-2 py-1 font-semibold">Reacties</th>
            {themas.map((th) => <th key={th} className="px-2 py-1 font-semibold">{th}</th>)}
            <th className="px-2 py-1 font-semibold">eNPS</th>
          </tr>
        </thead>
        <tbody>
          {rijen.map((g, i) => (
            <tr key={g.id}>
              <td className={cx("whitespace-nowrap px-2 py-2", i === 0 ? "font-bold" : "font-medium")}>{g.naam}</td>
              <td className="px-2 py-2 text-muted">{g.n}</td>
              {g.teWeinig ? <td colSpan={themas.length + 1} className="rounded-lg bg-slate-50 px-3 py-2 text-[13px] text-muted">Minder dan 5 reacties: niet getoond, zodat niemand herkenbaar is</td> : <>
                {themas.map((th) => {
                  const v = g.themas[th], oud = i === 0 ? vorige?.themas[th] : undefined, d = v != null && oud != null ? Math.round((v - oud) * 10) / 10 : null;
                  return <td key={th} className={cx("rounded-lg px-2 py-2 text-center font-semibold tabular-nums", scoreKleur(v))}>{fmt(v)}{d != null && d !== 0 && <span className="ml-1 text-[11px] font-medium">{d > 0 ? "▲" : "▼"}{Math.abs(d).toFixed(1).replace(".", ",")}</span>}</td>;
                })}
                <td className={cx("px-2 py-2 text-center font-bold tabular-nums", enpsKleur(g.enps))}>{g.enps == null ? "–" : g.enps > 0 ? `+${g.enps}` : g.enps}</td>
              </>}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[12px] text-muted">Score 1 tot 5. Groen vanaf 3,5, oranje 3 tot 3,5, rood onder 3. eNPS: % aanbevelers min % criticasters (−100 tot +100). ▲▼ = verschil met de vorige meting.</p>
    </div>
  );
}
