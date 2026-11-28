import { nuMs } from "@/lib/tijd";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ActieForm } from "@/components/actie-form";
import { cx } from "@/components/ui";
import { isHQ, mag, scopeVestigingen } from "@/lib/access";
import { startMeting } from "@/lib/acties-tevredenheid";
import { acties, metingen, respons, SOORT_LABEL, uitslag, vorigeVan, type MetingSoort } from "@/lib/tevredenheid";
import { vereisGebruiker } from "@/lib/session";
import { Blok, Kop, Kpi } from "../beheer-ui";
import { Heatmap } from "./heatmap";

const veld = "rounded-lg border border-line px-2.5 py-1.5 text-sm";
const datum = (d: Date) => d.toLocaleDateString("nl-NL", { day: "numeric", month: "short", year: "numeric" });

export default async function Tevredenheid() {
  const { u, org } = await vereisGebruiker();
  if (!mag(org, u, "tevredenheid", 1)) redirect("/beheer");
  const kan = mag(org, u, "tevredenheid");
  const alle = await metingen();
  const scope = new Set(scopeVestigingen(org, u));
  const zichtbaar = alle.filter((e) => !e.doelgroep.vestigingIds?.length || e.doelgroep.vestigingIds.some((v) => scope.has(v)));
  const nu = nuMs();
  const status = (e: (typeof alle)[number]) => (e.sluit == null ? "doorlopend" : e.sluit.getTime() > nu ? "loopt" : "gesloten");
  // Laatste grote meting (of anders de laatste puls) als uitgangspunt
  const hoofd = zichtbaar.find((e) => e.meting === "mto") ?? zichtbaar.find((e) => e.meting === "pulse");
  const [uit, vorigeUit, resp, lijstResp, open] = await Promise.all([
    hoofd ? uitslag(org, u, hoofd) : null,
    hoofd && vorigeVan(alle, hoofd) ? uitslag(org, u, vorigeVan(alle, hoofd)!) : null,
    hoofd ? respons(org, u, hoofd) : null,
    Promise.all(zichtbaar.map((e) => respons(org, u, e))),
    acties(org, u),
  ]);
  const openActies = open.filter((a) => a.status !== "klaar");

  return (
    <>
      <Kop titel="Tevredenheid" sub="Anoniem meten hoe het gaat, per vestiging vergelijken en er iets mee doen. Uitkomsten van groepen onder de 5 reacties tonen we niet." />
      {hoofd && uit && resp && (
        <>
          <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Kpi waarde={uit.totaal.enps == null ? "–" : `${uit.totaal.enps > 0 ? "+" : ""}${uit.totaal.enps}`} label={`eNPS · ${hoofd.titel}`} toon={uit.totaal.enps != null && uit.totaal.enps < 0 ? "rood" : "navy"} />
            <Kpi waarde={`${resp.pct}%`} label={`respons (${resp.deel} van ${resp.doel})`} />
            <Kpi waarde={String(openActies.length)} label="acties open in het plan" />
            <Kpi waarde={String(zichtbaar.filter((e) => status(e) !== "gesloten").length)} label="metingen lopen nu" />
          </div>
          <Blok titel={`Uitslag ${hoofd.titel}`} rechts={<Link href={`/beheer/tevredenheid/${hoofd.id}`} className="text-sm font-semibold text-navy-600 hover:underline">Details en actieplan ›</Link>}>
            <Heatmap themas={uit.themas as never} rijen={[uit.totaal, ...uit.vestigingen]} vorige={vorigeUit?.totaal} />
          </Blok>
        </>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Blok titel="Metingen">
          <div className="divide-y divide-line">
            {zichtbaar.map((e, i) => {
              const st = status(e), r = lijstResp[i];
              return (
                <Link key={e.id} href={`/beheer/tevredenheid/${e.id}`} className="flex flex-wrap items-center justify-between gap-2 py-3 hover:bg-slate-50">
                  <div><div className="font-semibold">{e.titel}</div><div className="text-[13px] text-muted">{SOORT_LABEL[e.meting as MetingSoort]} · {st === "doorlopend" ? "doorlopend" : `${datum(e.opent)} t/m ${datum(e.sluit!)}`} · {e.vragen.length} vragen</div></div>
                  <div className="flex items-center gap-3 text-sm">
                    <span className="text-muted">{st === "doorlopend" ? `${r.deel} reacties` : `${r.pct}% respons`}</span>
                    <span className={cx("rounded-full px-2.5 py-0.5 text-[12px] font-semibold", st === "loopt" ? "bg-emerald-50 text-emerald-800" : st === "doorlopend" ? "bg-navy-50 text-navy-700" : "bg-slate-100 text-slate-600")}>{st === "loopt" ? "Loopt" : st === "doorlopend" ? "Doorlopend" : "Gesloten"}</span>
                  </div>
                </Link>
              );
            })}
            {!zichtbaar.length && <p className="py-3 text-sm text-muted">Nog geen metingen.</p>}
          </div>
        </Blok>
        {kan && (
          <Blok titel="Meting starten">
            <ActieForm actie={startMeting} knop="Meting starten" variant="rood" reset succes="Gestart. Medewerkers zien hem bij Te doen.">
              <select name="soort" className={cx(veld, "w-full")} defaultValue="pulse">
                <option value="pulse">Pulsmeting · 5 vragen, 1 minuut</option>
                {isHQ(u) && <option value="mto">Tevredenheidsonderzoek · 7 thema&apos;s, 4 minuten</option>}
                {isHQ(u) && <option value="onboarding">Eerste maand · doorlopend, automatisch na 4 weken</option>}
                {isHQ(u) && <option value="exit">Vertrek · doorlopend, automatisch bij uitdiensttreding</option>}
              </select>
              <input name="titel" placeholder="Titel (optioneel)" className={cx(veld, "w-full")} />
              <label className="flex items-center gap-2 text-sm text-muted">Open voor <input name="dagen" type="number" min={3} max={60} defaultValue={14} className={cx(veld, "w-20")} /> dagen</label>
              <div className="text-sm"><span className="text-muted">Vestigingen {isHQ(u) ? "(leeg = hele keten)" : ""}:</span>
                <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">{org.vestigingen.filter((v) => scope.has(v.id)).map((v) => <label key={v.id} className="flex items-center gap-1.5"><input type="checkbox" name="vestiging" value={v.id} /> {v.naam}</label>)}</div>
              </div>
              <p className="text-[12px] text-muted">Vragen komen uit een vaste vragenlijst, zodat je metingen en vestigingen eerlijk kunt vergelijken. Antwoorden zijn anoniem; we bewaren alleen de vestiging.</p>
            </ActieForm>
          </Blok>
        )}
      </div>

      {openActies.length > 0 && (
        <Blok titel="Actieplan" className="mt-6">
          <div className="divide-y divide-line">
            {openActies.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                <div><span className="mr-2 rounded-full bg-navy-50 px-2 py-0.5 text-[12px] font-semibold text-navy-700">{a.thema}</span>{a.tekst}</div>
                <span className="text-muted">{a.vestigingId ? org.vestigingen.find((v) => v.id === a.vestigingId)?.naam : "Hele keten"} · {a.status === "bezig" ? "bezig" : "open"}{a.deadline ? ` · vóór ${new Date(a.deadline).toLocaleDateString("nl-NL", { day: "numeric", month: "short" })}` : ""}</span>
              </div>
            ))}
          </div>
        </Blok>
      )}
    </>
  );
}
