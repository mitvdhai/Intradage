import { and, eq, inArray, ne } from "drizzle-orm";
import { SJABLONEN } from "../tevredenheid-sjablonen";
import type { DB } from "./client";
import * as t from "./schema";

// Demodata voor tevredenheid en verzuim. Alleen op de demo-organisatie (met u-sanne).

const dag = (d: number) => { const x = new Date(); x.setDate(x.getDate() + d); return x.toLocaleDateString("sv-SE"); };
const ts = (d: number) => new Date(Date.now() + d * 864e5);

/** Deterministische "willekeur", zodat de demo elke keer hetzelfde oogt. */
function rng(seed: number) { let s = seed; return () => (s = (s * 9301 + 49297) % 233280) / 233280; }
const rond = (v: number) => Math.max(1, Math.min(5, Math.round(v)));

const BASIS: Record<string, Record<string, number>> = {
  "v-centrum": { Werkplezier: 4.1, Team: 4.3, Leidinggevende: 3.9, "Rooster en werkdruk": 3.1, Ontwikkeling: 3.6, Waardering: 3.4, "Werkplek en veiligheid": 3.9 },
  "v-markt": { Werkplezier: 3.6, Team: 3.9, Leidinggevende: 3.0, "Rooster en werkdruk": 2.8, Ontwikkeling: 3.3, Waardering: 3.2, "Werkplek en veiligheid": 3.5 },
};
const GOED = ["Leuke collega's, we lachen veel", "Fijne shiftleiders die meehelpen als het druk is", "Ik kan mijn uren goed combineren met school", "Gezellige sfeer op zaterdag", "Je leert snel alles"];
const BETER = ["Rooster eerder bekend, nu soms pas op vrijdag", "Meer handen op vrijdagavond", "Nieuwe frituurmanden, de oude zijn krom", "Vaker een compliment als het druk was", "Pauzes worden soms vergeten als het druk is", "Duidelijker wie wat doet bij sluiten"];

export async function seedTevredenheid(db: DB) {
  const [demo] = await db.select().from(t.gebruiker).where(eq(t.gebruiker.id, "u-sanne"));
  if (!demo) return;
  const mensen = await db.select({ id: t.gebruiker.id, fn: t.gebruiker.franchisenemerId, rol: t.gebruiker.rol }).from(t.gebruiker)
    .where(and(eq(t.gebruiker.actief, true), ne(t.gebruiker.rol, "hq"), ne(t.gebruiker.rol, "franchisenemer")));
  const gv = await db.select().from(t.gebruikerVestiging).where(inArray(t.gebruikerVestiging.gebruikerId, mensen.map((m) => m.id)));
  const vestVan = (id: string) => gv.find((x) => x.gebruikerId === id)?.vestigingId ?? null;

  const metingen = [
    { id: "e-mto-voorjaar", titel: "Tevredenheidsonderzoek voorjaar 2026", soort: "mto" as const, opent: ts(-230), sluit: ts(-216), deel: 0.9, plus: 0 },
    { id: "e-pulse-nov", titel: "Pulsmeting november", soort: "pulse" as const, opent: ts(-6), sluit: ts(8), deel: 0.65, plus: 0.4 },
  ];
  for (const [i, m] of metingen.entries()) {
    const sj = SJABLONEN[m.soort];
    await db.insert(t.enquete).values({ id: m.id, titel: m.titel, intro: sj.intro, type: m.soort === "pulse" ? "pulse" : "survey", meting: m.soort, vragen: sj.vragen, doelgroep: {}, anoniem: true, gemaaktDoor: "u-joost", opent: m.opent, sluit: m.sluit });
    const r = rng(17 + i * 31);
    for (const p of mensen) {
      if (p.id === "u-sanne" && m.soort === "pulse") continue; // Sanne heeft hem nog te doen
      if (r() > m.deel) continue;
      const v = vestVan(p.id);
      const basis = BASIS[v ?? ""] ?? BASIS["v-markt"];
      const antwoorden: Record<string, string | number> = {};
      for (const q of sj.vragen) {
        if (q.type === "schaal" && q.thema) antwoorden[q.id] = rond((basis[q.thema] ?? 3.5) + (q.thema === "Rooster en werkdruk" ? m.plus : 0) + (r() - 0.5) * 1.8);
        else if (q.type === "schaal") antwoorden[q.id] = Math.max(0, Math.min(10, Math.round(7 + (v === "v-centrum" ? 1 : -0.5) + (r() - 0.5) * 5)));
        else if (q.type === "open" && r() < 0.45) antwoorden[q.id] = (q.id === "goed" ? GOED : BETER)[Math.floor(r() * (q.id === "goed" ? GOED : BETER).length)];
      }
      await db.insert(t.enqueteDeelname).values({ enqueteId: m.id, gebruikerId: p.id, tijd: new Date(m.opent.getTime() + r() * 5 * 864e5) });
      await db.insert(t.enqueteAntwoord).values({ enqueteId: m.id, gebruikerId: null, franchisenemerId: p.fn, vestigingId: v, antwoorden });
    }
  }
  // Doorlopende metingen: eerste maand en vertrek
  await db.insert(t.enquete).values([
    { id: "e-onboarding", titel: SJABLONEN.onboarding.titel, intro: SJABLONEN.onboarding.intro, type: "survey", meting: "onboarding", vragen: SJABLONEN.onboarding.vragen, doelgroep: {}, anoniem: true, gemaaktDoor: "u-joost", opent: ts(-200), sluit: null },
    { id: "e-exit", titel: SJABLONEN.exit.titel, intro: SJABLONEN.exit.intro, type: "survey", meting: "exit", vragen: SJABLONEN.exit.vragen, doelgroep: {}, anoniem: true, gemaaktDoor: "u-joost", opent: ts(-200), sluit: null },
  ]);
  await db.insert(t.tevredenheidActie).values([
    { id: "ta-rooster", enqueteId: "e-mto-voorjaar", vestigingId: "v-centrum", thema: "Rooster en werkdruk", tekst: "Rooster minstens 3 weken vooruit publiceren", eigenaarId: "u-erik", status: "klaar", deadline: dag(-150), gedeeld: true },
    { id: "ta-vrijdag", enqueteId: "e-mto-voorjaar", vestigingId: "v-markt", thema: "Rooster en werkdruk", tekst: "Extra kracht op vrijdag- en zaterdagavond", eigenaarId: "u-erik", status: "bezig", deadline: dag(10), gedeeld: true },
    { id: "ta-pluim", enqueteId: "e-mto-voorjaar", vestigingId: null, thema: "Waardering", tekst: "Elke maand de pluimen-top-3 in de teamchat zetten", eigenaarId: "u-joost", status: "open", deadline: dag(20), gedeeld: true },
    { id: "ta-manden", enqueteId: "e-mto-voorjaar", vestigingId: "v-centrum", thema: "Werkplek en veiligheid", tekst: "Nieuwe frituurmanden bestellen", eigenaarId: "u-yara", status: "klaar", deadline: dag(-180), gedeeld: true },
  ]);
}

export async function seedVerzuim(db: DB) {
  const [demo] = await db.select().from(t.gebruiker).where(eq(t.gebruiker.id, "u-lieke"));
  if (!demo) return;
  const v = (id: string, gebruikerId: string, van: number, tot: number | null) => ({ id, gebruikerId, type: "ziek" as const, van: dag(van), tot: tot === null ? null : dag(tot), status: "goedgekeurd" as const });
  await db.insert(t.verlof).values([
    // Afgeronde meldingen over het afgelopen jaar
    v("vz-sanne-1", "u-sanne", -300, -298), v("vz-daan-1", "u-daan", -210, -206), v("vz-eva-1", "u-eva", -120, -119), v("vz-ruben-1", "u-ruben", -75, -71),
    // Noah: drie korte meldingen in een jaar → signaal frequent verzuim
    v("vz-noah-1", "u-noah", -190, -189), v("vz-noah-2", "u-noah", -96, -95), v("vz-noah-3", "u-noah", -20, -18),
    // Lieke: lang ziek, week 7; arbo en probleemanalyse gedaan, plan van aanpak komt eraan
    v("vz-lieke", "u-lieke", -48, null),
  ]).onConflictDoNothing();
  await db.insert(t.verzuimStap).values([
    { verlofId: "vz-lieke", stap: "arbo", gedaan: dag(-47), door: "u-erik", notitie: "Gemeld bij de arbodienst" },
    { verlofId: "vz-lieke", stap: "probleemanalyse", gedaan: dag(-8), door: "u-erik", notitie: "Advies ontvangen: start met aangepast werk na overleg" },
  ]);
}
