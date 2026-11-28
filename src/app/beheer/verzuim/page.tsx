import { redirect } from "next/navigation";
import { ActieForm } from "@/components/actie-form";
import { cx } from "@/components/ui";
import { mag, scopeVestigingen } from "@/lib/access";
import { meldBeterNamens, meldZiekNamens, vinkStapAf } from "@/lib/acties-verzuim";
import { isoDatum } from "@/lib/personeel/sjablonen";
import { vereisGebruiker } from "@/lib/session";
import { lopendeDossiers, verzuimCijfers } from "@/lib/verzuim";
import { Blok, Kop, Kpi } from "../beheer-ui";

const veld = "rounded-lg border border-line px-2.5 py-1.5 text-sm";
const dag = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("nl-NL", { day: "numeric", month: "short", year: "numeric" });
const pct = (v: number) => `${v.toFixed(1).replace(".", ",")}%`;

export default async function Verzuim() {
  const { u, org } = await vereisGebruiker();
  if (!mag(org, u, "verzuim", 1)) redirect("/beheer");
  // HQ ziet cijfers; namen en dossiers alleen bij de werkgever (franchisenemer en leiding van de vestiging)
  const werkgever = u.rol !== "hq";
  const kan = werkgever && mag(org, u, "verzuim");
  const [cijfers, dossiers] = await Promise.all([verzuimCijfers(org, u), werkgever ? lopendeDossiers(org, u) : Promise.resolve([])]);
  const { totaal } = cijfers;
  const scope = scopeVestigingen(org, u);
  const team = org.gebruikers.filter((g) => g.rol !== "hq" && g.vestigingIds.some((v) => scope.includes(v)) && !dossiers.some((d) => d.gebruikerId === g.id));
  const vandaag = isoDatum(new Date());

  return (
    <>
      <Kop titel="Verzuim" sub={`Cijfers over de afgelopen ${cijfers.maanden} maanden en begeleiding volgens de Wet verbetering poortwachter`} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi waarde={pct(totaal.pct)} label="verzuimpercentage" toon={totaal.pct >= 5 ? "rood" : "navy"} />
        <Kpi waarde={totaal.frequentie.toFixed(2).replace(".", ",")} label="meldingen per medewerker" toon={totaal.frequentie >= 1.5 ? "rood" : "navy"} />
        <Kpi waarde={totaal.gemDuur == null ? "–" : `${String(totaal.gemDuur).replace(".", ",")} d`} label="gemiddelde duur (hersteld)" />
        <Kpi waarde={String(totaal.lopend)} label="nu ziek" toon={totaal.lopend ? "rood" : "navy"} />
      </div>

      <Blok titel="Per vestiging">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead><tr className="text-left text-[11px] uppercase tracking-wide text-muted"><th className="px-2 py-2">Vestiging</th><th className="px-2 py-2">Medewerkers</th><th className="px-2 py-2">Verzuim%</th><th className="px-2 py-2">Meldingen</th><th className="px-2 py-2">Per medewerker</th><th className="px-2 py-2">Gem. duur</th><th className="px-2 py-2">Nu ziek</th></tr></thead>
            <tbody>
              {[totaal, ...cijfers.perVestiging].map((c, i) => (
                <tr key={c.id} className={cx("border-t border-line", i === 0 && "font-bold")}>
                  <td className="px-2 py-2.5">{c.naam}</td><td className="px-2 py-2.5 tabular-nums">{c.mensen}</td>
                  <td className="px-2 py-2.5 tabular-nums"><span className={cx("rounded-md px-2 py-0.5", c.pct >= 5 ? "bg-rose-100 text-rose-900" : c.pct >= 3.5 ? "bg-amber-50 text-amber-900" : "bg-emerald-50 text-emerald-900")}>{pct(c.pct)}</span></td>
                  <td className="px-2 py-2.5 tabular-nums">{c.meldingen}</td><td className="px-2 py-2.5 tabular-nums">{c.frequentie.toFixed(2).replace(".", ",")}</td>
                  <td className="px-2 py-2.5 tabular-nums">{c.gemDuur == null ? "–" : `${String(c.gemDuur).replace(".", ",")} d`}</td><td className="px-2 py-2.5 tabular-nums">{c.lopend}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[12px] text-muted">Verzuimpercentage = ziektedagen gedeeld door beschikbare kalenderdagen. Kleur: groen onder 3,5%, oranje tot 5%, rood vanaf 5%.</p>
      </Blok>

      {!werkgever && <p className="mt-6 rounded-xl bg-navy-50 px-4 py-3 text-sm text-navy-800">Als hoofdkantoor zie je de cijfers, geen namen. De begeleiding van zieke medewerkers ligt bij de werkgever: de franchisenemer en de leiding van de vestiging.</p>}

      {werkgever && (
        <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
          <Blok titel={`Lopende ziekmeldingen (${dossiers.length})`}>
            <div className="space-y-4">
              {dossiers.map((d) => (
                <div key={d.verlofId} className="rounded-xl border border-line p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div><strong>{d.naam}</strong> <span className="text-sm text-muted">· ziek sinds {dag(d.van)} · week {d.week}</span></div>
                    {d.volgende && <span className={cx("rounded-full px-2.5 py-0.5 text-[12px] font-semibold", d.volgende.telaat ? "bg-rose-100 text-rose-900" : "bg-amber-50 text-amber-900")}>{d.volgende.telaat ? "Te laat: " : "Volgende: "}{d.volgende.titel} · {dag(d.volgende.deadline)}</span>}
                  </div>
                  <ol className="mt-3 space-y-2">
                    {d.stappen.map((s) => (
                      <li key={s.stap} className="flex flex-wrap items-start gap-3 text-sm">
                        <span className={cx("mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white", s.gedaan ? "bg-emerald-600" : s.telaat ? "bg-rose-600" : "bg-slate-300")}>{s.gedaan ? "✓" : s.telaat ? "!" : ""}</span>
                        <div className="min-w-0 flex-1">
                          <div className="font-medium">{s.titel} <span className="font-normal text-muted">· {s.wie}</span></div>
                          <div className="text-[13px] text-muted">{s.gedaan ? `Gedaan op ${dag(s.gedaan)}${s.notitie ? ` · ${s.notitie}` : ""}` : `Uiterlijk ${dag(s.deadline)} · ${s.uitleg}`}</div>
                        </div>
                        {kan && !s.gedaan && s.nu && (
                          <ActieForm actie={vinkStapAf.bind(null, d.verlofId, s.stap)} knop="Afvinken" className="flex w-full flex-wrap items-center gap-2 pl-8">
                            <input name="datum" type="date" defaultValue={vandaag} className={veld} aria-label="Datum" />
                            <input name="notitie" placeholder="Notitie, geen medische info" className={cx(veld, "w-56")} aria-label="Notitie" />
                          </ActieForm>
                        )}
                      </li>
                    ))}
                  </ol>
                  {kan && <ActieForm actie={meldBeterNamens.bind(null, d.verlofId)} knop="Hersteld melden" variant="licht" className="mt-3 flex items-center gap-2"><input name="tot" type="date" defaultValue={vandaag} className={veld} aria-label="Hersteld per" /></ActieForm>}
                </div>
              ))}
              {!dossiers.length && <p className="text-sm text-muted">Niemand ziek gemeld. Mooi zo.</p>}
            </div>
          </Blok>
          <div className="space-y-6">
            {cijfers.frequent.length > 0 && (
              <Blok titel="Frequent verzuim">
                <p className="mb-2 text-sm text-muted">3 of meer meldingen in 12 maanden. Een goed moment voor een open gesprek: gaat het wel goed, en kunnen we iets doen?</p>
                <ul className="divide-y divide-line text-sm">{cijfers.frequent.map((f) => <li key={f.gebruikerId} className="flex justify-between py-2"><span>{f.naam}</span><span className="text-muted">{f.meldingen} meldingen</span></li>)}</ul>
              </Blok>
            )}
            {kan && (
              <Blok titel="Ziek melden namens medewerker">
                <ActieForm actie={meldZiekNamens} knop="Ziek melden" variant="rood" reset>
                  <select name="medewerker" className={cx(veld, "w-full")}>{team.map((g) => <option key={g.id} value={g.id}>{g.voornaam} {g.achternaam}</option>)}</select>
                  <label className="flex items-center gap-2 text-sm text-muted">Eerste ziektedag <input name="van" type="date" defaultValue={vandaag} className={veld} /></label>
                  <p className="text-[12px] text-muted">De diensten van vandaag en morgen komen vrij als open dienst. Vraag niet naar de ziekte en leg die niet vast: dat is aan de bedrijfsarts.</p>
                </ActieForm>
              </Blok>
            )}
            <Blok titel="Zo werkt het">
              <ul className="space-y-1.5 text-sm text-muted">
                <li><b className="text-ink">Week 1:</b> ziekmelding bij arbodienst of bedrijfsarts</li>
                <li><b className="text-ink">Week 6:</b> probleemanalyse door de bedrijfsarts</li>
                <li><b className="text-ink">Week 8:</b> plan van aanpak, daarna elke 6 weken een voortgangsgesprek</li>
                <li><b className="text-ink">Week 42:</b> ziekmelding bij UWV</li>
                <li><b className="text-ink">Week 52:</b> eerstejaarsevaluatie</li>
                <li><b className="text-ink">Week 88–93:</b> re-integratieverslag en WIA-aanvraag</li>
              </ul>
              <p className="mt-2 text-[12px] text-muted">Te laat? Dan kan UWV een loonsanctie opleggen. Je krijgt elke stap een week van tevoren in Te doen.</p>
            </Blok>
          </div>
        </div>
      )}
    </>
  );
}
