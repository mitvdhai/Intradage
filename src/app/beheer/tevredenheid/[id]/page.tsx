import { nuMs } from "@/lib/tijd";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ActieForm } from "@/components/actie-form";
import { cx } from "@/components/ui";
import { isHQ, mag, scopeVestigingen } from "@/lib/access";
import { sluitMeting, voegActieToe, zetActie } from "@/lib/acties-tevredenheid";
import { enquete } from "@/lib/betrokkenheid";
import { acties, metingen, respons, SOORT_LABEL, THEMAS, uitslag, vorigeVan, type MetingSoort, type Thema } from "@/lib/tevredenheid";
import { vereisGebruiker } from "@/lib/session";
import { Blok, Kop, Kpi } from "../../beheer-ui";
import { Heatmap } from "../heatmap";

const veld = "rounded-lg border border-line px-2.5 py-1.5 text-sm";

export default async function MetingDetail({ params }: PageProps<"/beheer/tevredenheid/[id]">) {
  const { id } = await params;
  const { u, org } = await vereisGebruiker();
  if (!mag(org, u, "tevredenheid", 1)) redirect("/beheer");
  const e = await enquete(id);
  if (!e?.meting) notFound();
  const scope = scopeVestigingen(org, u);
  if (e.doelgroep.vestigingIds?.length && !e.doelgroep.vestigingIds.some((v) => scope.includes(v))) notFound();
  const kan = mag(org, u, "tevredenheid");
  const vorige = vorigeVan(await metingen(), e);
  const [uit, vorigeUit, resp, plan] = await Promise.all([uitslag(org, u, e), vorige ? uitslag(org, u, vorige) : null, respons(org, u, e), acties(org, u, { enqueteId: e.id })]);
  // Laagst scorende thema's: daar begint het gesprek
  const laag = (uit.themas as Thema[]).map((th) => ({ th, v: uit.totaal.themas[th] ?? null })).filter((x) => x.v != null).sort((a, b) => a.v! - b.v!).slice(0, 2);
  const mensen = org.gebruikers.filter((g) => g.rol !== "medewerker" && (isHQ(g) ? isHQ(u) : g.vestigingIds.some((v) => scope.includes(v))));
  const naam = (gid: string | null) => { const g = org.gebruikers.find((x) => x.id === gid); return g ? `${g.voornaam} ${g.achternaam}` : "–"; };
  const lopend = e.sluit == null || e.sluit.getTime() > nuMs();

  return (
    <>
      <Kop titel={e.titel} sub={`${SOORT_LABEL[e.meting as MetingSoort]} · ${e.sluit ? `t/m ${e.sluit.toLocaleDateString("nl-NL", { day: "numeric", month: "long", year: "numeric" })}` : "doorlopend"}${vorige ? ` · vergeleken met ${vorige.titel}` : ""}`}
        rechts={<div className="flex gap-2"><Link href="/beheer/tevredenheid" className="rounded-lg bg-white px-3.5 py-2 text-sm font-semibold ring-1 ring-line">Alle metingen</Link>{kan && isHQ(u) && lopend && <form action={sluitMeting.bind(null, e.id)}><button className="rounded-lg bg-white px-3.5 py-2 text-sm font-semibold ring-1 ring-line">Sluiten</button></form>}</div>} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi waarde={uit.totaal.enps == null ? "–" : `${uit.totaal.enps > 0 ? "+" : ""}${uit.totaal.enps}`} label="eNPS" toon={uit.totaal.enps != null && uit.totaal.enps < 0 ? "rood" : "navy"} />
        <Kpi waarde={e.sluit == null ? String(resp.deel) : `${resp.pct}%`} label={e.sluit == null ? "reacties tot nu toe" : `respons (${resp.deel} van ${resp.doel})`} />
        <Kpi waarde={laag[0] ? laag[0].th : "–"} label="laagst scorende thema" toon={laag[0] && laag[0].v! < 3.5 ? "rood" : "navy"} />
        <Kpi waarde={String(plan.length)} label="acties in het plan" />
      </div>

      {uit.themas.length > 0 && <Blok titel="Per vestiging"><Heatmap themas={uit.themas as Thema[]} rijen={[uit.totaal, ...uit.vestigingen]} vorige={vorigeUit?.totaal} /></Blok>}

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        {(uit.keuze.length > 0 || uit.open.length > 0) && (
          <Blok titel="Wat mensen zeggen">
            {uit.keuze.map((k) => { const n = k.verdeling.reduce((s, x) => s + x.aantal, 0) || 1; return (
              <div key={k.vraag} className="mb-4"><div className="mb-2 text-sm font-semibold">{k.vraag}</div>
                {k.verdeling.filter((x) => x.aantal).sort((a, b) => b.aantal - a.aantal).map((x) => <div key={x.label} className="mb-1 flex items-center gap-2 text-sm"><span className="w-56 shrink-0">{x.label}</span><div className="h-2.5 flex-1 rounded-full bg-slate-100"><div className="h-2.5 rounded-full bg-navy-500" style={{ width: `${(x.aantal / n) * 100}%` }} /></div><span className="w-10 text-right tabular-nums text-muted">{x.aantal}</span></div>)}
              </div>); })}
            {uit.open.map((o) => (
              <div key={o.vraag} className="mb-4"><div className="mb-2 text-sm font-semibold">{o.vraag} <span className="font-normal text-muted">({o.antwoorden.length})</span></div>
                <ul className="space-y-1.5">{o.antwoorden.slice(0, 12).map((a, i) => <li key={i} className="rounded-lg bg-slate-50 px-3 py-2 text-sm">“{a}”</li>)}</ul>
              </div>
            ))}
            <p className="text-[12px] text-muted">Open antwoorden tonen we alleen voor de hele groep, niet per vestiging, en zonder namen.</p>
          </Blok>
        )}
        {uit.totaal.teWeinig && <Blok titel="Nog te weinig reacties"><p className="text-sm text-muted">Er zijn {uit.totaal.n} reacties. Vanaf 5 laten we uitkomsten zien, zodat niemand herkenbaar is.</p></Blok>}

        <Blok titel="Actieplan">
          {laag.length > 0 && <p className="mb-3 text-sm text-muted">Begin bij <b className="text-ink">{laag.map((x) => x.th).join(" en ")}</b>: daar scoort deze meting het laagst. Bespreek de uitslag met het team en kies samen 1 of 2 acties.</p>}
          <div className="mb-4 divide-y divide-line">
            {plan.map((a) => (
              <div key={a.id} className="py-2.5 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div><span className="mr-2 rounded-full bg-navy-50 px-2 py-0.5 text-[12px] font-semibold text-navy-700">{a.thema}</span>{a.tekst}</div>
                  <span className={cx("rounded-full px-2 py-0.5 text-[12px] font-semibold", a.status === "klaar" ? "bg-emerald-50 text-emerald-800" : a.status === "bezig" ? "bg-amber-50 text-amber-800" : "bg-slate-100 text-slate-600")}>{a.status}</span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-3 text-[13px] text-muted">
                  <span>{a.vestigingId ? org.vestigingen.find((v) => v.id === a.vestigingId)?.naam : "Hele keten"} · {naam(a.eigenaarId)}{a.deadline ? ` · vóór ${new Date(a.deadline).toLocaleDateString("nl-NL", { day: "numeric", month: "short" })}` : ""}</span>
                  {a.gedeeld && <span className="text-emerald-700">gedeeld met medewerkers</span>}
                  {kan && <span className="ml-auto flex gap-1.5">
                    {a.status !== "bezig" && a.status !== "klaar" && <form action={zetActie.bind(null, a.id, { status: "bezig" })}><button className="rounded-md px-2 py-1 ring-1 ring-line hover:bg-slate-50">Bezig</button></form>}
                    {a.status !== "klaar" && <form action={zetActie.bind(null, a.id, { status: "klaar" })}><button className="rounded-md px-2 py-1 ring-1 ring-line hover:bg-slate-50">Klaar</button></form>}
                    <form action={zetActie.bind(null, a.id, { gedeeld: !a.gedeeld })}><button className="rounded-md px-2 py-1 ring-1 ring-line hover:bg-slate-50">{a.gedeeld ? "Niet delen" : "Deel met team"}</button></form>
                  </span>}
                </div>
              </div>
            ))}
            {!plan.length && <p className="py-2 text-sm text-muted">Nog geen acties.</p>}
          </div>
          {kan && (
            <ActieForm actie={voegActieToe.bind(null, e.id)} knop="Actie toevoegen" reset className="rounded-xl bg-slate-50 p-3">
              <div className="grid gap-2 md:grid-cols-2">
                <select name="thema" className={veld} defaultValue={laag[0]?.th ?? THEMAS[0]}>{THEMAS.map((th) => <option key={th}>{th}</option>)}</select>
                <select name="vestiging" className={veld}>{isHQ(u) && <option value="">Hele keten</option>}{org.vestigingen.filter((v) => scope.includes(v.id)).map((v) => <option key={v.id} value={v.id}>{v.naam}</option>)}</select>
              </div>
              <input name="tekst" placeholder="Wat gaan we doen? Bijv. rooster 3 weken vooruit publiceren" className={cx(veld, "w-full")} />
              <div className="grid gap-2 md:grid-cols-2">
                <select name="eigenaar" className={veld} defaultValue={u.id}>{mensen.map((g) => <option key={g.id} value={g.id}>{g.voornaam} {g.achternaam}</option>)}</select>
                <input name="deadline" type="date" className={veld} />
              </div>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="gedeeld" defaultChecked /> Delen met medewerkers (“jij zei, wij doen”)</label>
            </ActieForm>
          )}
        </Blok>
      </div>
    </>
  );
}
