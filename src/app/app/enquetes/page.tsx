import { BarChart3, CheckCircle2, Lightbulb, MessageSquareHeart, Vote } from "lucide-react";
import { Label, Leeg, Lijst, PageTop, Rij, Sectie } from "@/components/ui";
import { enquetesVoor } from "@/lib/betrokkenheid";
import { acties } from "@/lib/tevredenheid";
import { vereisGebruiker } from "@/lib/session";

const ICOON = { poll: Vote, pulse: MessageSquareHeart, enps: BarChart3, survey: MessageSquareHeart, idee: Lightbulb };
const MET: Record<string, string> = { mto: "Tevredenheidsonderzoek", pulse: "Pulsmeting", onboarding: "Je eerste maand", exit: "Terugblik" };
const TYPE = { poll: "Poll", pulse: "Korte vraag", enps: "Kwartaalvraag", survey: "Enquête", idee: "Ideeënbox" };

export default async function Enquetes() {
  const { u, org } = await vereisGebruiker();
  const lijst = await enquetesVoor(org, u);
  const open = lijst.filter((e) => e.open && (!e.gedaan || e.type === "idee"));
  const klaar = lijst.filter((e) => !open.includes(e));
  // "Jij zei, wij doen": gedeelde acties uit tevredenheidsmetingen, voor jouw vestiging(en) en de hele keten
  const gedaan = (await acties(org, u, { alleenGedeeld: true, vestigingIds: u.vestigingIds })).slice(0, 6);
  return (
    <>
      <PageTop terug={{ href: "/app/meer", label: "Meer" }} titel="Enquêtes" sub="Jouw mening telt. Anonieme vragen blijven echt anoniem." />
      {gedaan.length > 0 && (
        <Sectie titel="Jij zei, wij doen">
          <div className="space-y-2">
            {gedaan.map((a) => (
              <div key={a.id} className="rounded-2xl bg-white p-4">
                <div className="flex items-center justify-between gap-2"><span className="text-[12px] font-semibold uppercase tracking-wide text-muted">{a.thema}</span><Label toon={a.status === "klaar" ? "groen" : "navy"}>{a.status === "klaar" ? "Gedaan" : a.status === "bezig" ? "Mee bezig" : "Gepland"}</Label></div>
                <p className="mt-1 text-[15px] font-medium">{a.tekst}</p>
              </div>
            ))}
          </div>
        </Sectie>
      )}
      <Sectie titel="Open">
        {open.length ? (
          <Lijst>
            {open.map((e) => { const I = ICOON[e.type]; return <Rij key={e.id} href={`/app/enquetes/${e.id}`} toon={e.type === "idee" ? "navy" : "rood"} icoon={<I size={18} />} titel={e.titel} sub={`${e.meting ? MET[e.meting] : TYPE[e.type]}${e.anoniem ? " · anoniem" : ""}${e.sluit ? ` · tot ${e.sluit.toLocaleDateString("nl-NL", { day: "numeric", month: "short" })}` : ""}`} />; })}
          </Lijst>
        ) : <Leeg>Je hebt alles ingevuld. Dank je wel!</Leeg>}
      </Sectie>
      {klaar.length > 0 && (
        <Sectie titel="Ingevuld of gesloten">
          <Lijst>
            {klaar.map((e) => { const I = ICOON[e.type]; return <Rij key={e.id} href={`/app/enquetes/${e.id}`} toon="grijs" icoon={<I size={18} />} titel={e.titel} sub={e.meting ? MET[e.meting] : TYPE[e.type]} rechts={e.gedaan ? <Label toon="groen"><CheckCircle2 size={12} className="mr-1" /> Ingevuld</Label> : <Label toon="grijs">Gesloten</Label>} />; })}
          </Lijst>
        </Sectie>
      )}
    </>
  );
}
