import "server-only";
import { and, eq, gte, inArray, isNull, or } from "drizzle-orm";
import { scopeVestigingen } from "./access";
import { getDb } from "./db/client";
import * as t from "./db/schema";
import type { Org } from "./org";
import { isoDatum } from "./personeel/sjablonen";
import type { Gebruiker } from "./types";

// ---------------------------------------------------------------------------
// Verzuim: cijfers per vestiging en begeleiding volgens de Wet verbetering
// poortwachter. Geen diagnoses of medische informatie: die horen bij de
// bedrijfsarts, niet bij de werkgever.
// ---------------------------------------------------------------------------

export interface PoortwachterStap { stap: string; titel: string; wie: string; dag: number; uitleg: string }

/** Wettelijke stappen, gerekend vanaf de eerste ziektedag. */
export const POORTWACHTER: PoortwachterStap[] = [
  { stap: "arbo", titel: "Ziekmelding bij arbodienst of bedrijfsarts", wie: "Werkgever", dag: 7, uitleg: "Uiterlijk in de eerste week." },
  { stap: "probleemanalyse", titel: "Probleemanalyse", wie: "Bedrijfsarts", dag: 42, uitleg: "Week 6: wat kan de medewerker nog wel?" },
  { stap: "plan-van-aanpak", titel: "Plan van aanpak", wie: "Werkgever en medewerker", dag: 56, uitleg: "Week 8, samen opgesteld; wijs ook een casemanager aan." },
  { stap: "uwv-42", titel: "Ziekmelding bij UWV", wie: "Werkgever", dag: 42 * 7, uitleg: "In week 42 (de 42e-weeksmelding)." },
  { stap: "eerstejaars", titel: "Eerstejaarsevaluatie", wie: "Werkgever en medewerker", dag: 52 * 7, uitleg: "Uiterlijk week 52." },
  { stap: "wia", titel: "Re-integratieverslag en WIA-aanvraag", wie: "Medewerker, met werkgever", dag: 88 * 7, uitleg: "Rond week 88 tot 93." },
];
/** Na het plan van aanpak: minstens elke 6 weken een voortgangsgesprek. */
export const EVALUATIE_DAGEN = 42;

const dagenTussen = (a: string, b: string) => Math.round((new Date(`${b}T12:00:00`).getTime() - new Date(`${a}T12:00:00`).getTime()) / 864e5);
const plus = (iso: string, d: number) => { const x = new Date(`${iso}T12:00:00`); x.setDate(x.getDate() + d); return isoDatum(x); };

export interface Dossier {
  verlofId: string; gebruikerId: string; naam: string; vestigingId?: string; van: string; dagen: number; week: number;
  stappen: (PoortwachterStap & { deadline: string; gedaan?: string; notitie?: string | null; telaat: boolean; nu: boolean })[];
  volgende?: { titel: string; deadline: string; telaat: boolean; stap: string };
}

/** Lopende ziekmeldingen met hun poortwachter-tijdlijn. */
export async function lopendeDossiers(org: Org, u: Gebruiker): Promise<Dossier[]> {
  const db = await getDb();
  const scope = new Set(scopeVestigingen(org, u));
  const mensen = org.gebruikers.filter((g) => g.vestigingIds.some((v) => scope.has(v)));
  if (!mensen.length) return [];
  const ziek = await db.select().from(t.verlof).where(and(eq(t.verlof.type, "ziek"), isNull(t.verlof.tot), inArray(t.verlof.gebruikerId, mensen.map((m) => m.id))));
  const stappen = ziek.length ? await db.select().from(t.verzuimStap).where(inArray(t.verzuimStap.verlofId, ziek.map((z) => z.id))) : [];
  const vandaag = isoDatum(new Date());
  return ziek.map((z) => {
    const m = mensen.find((x) => x.id === z.gebruikerId)!;
    const dagen = dagenTussen(z.van, vandaag) + 1;
    const eigen = stappen.filter((s) => s.verlofId === z.id);
    // Alleen stappen tonen die binnen bereik komen: de eerstvolgende twee plus alles wat al voorbij is
    const lijst = POORTWACHTER.map((p) => {
      const deadline = plus(z.van, p.dag - 1), s = eigen.find((x) => x.stap === p.stap);
      return { ...p, deadline, gedaan: s?.gedaan, notitie: s?.notitie, telaat: !s && deadline < vandaag, nu: false };
    });
    // Voortgangsgesprekken na het plan van aanpak, elke 6 weken
    const pva = eigen.find((x) => x.stap === "plan-van-aanpak");
    if (pva) {
      const evals = eigen.filter((x) => x.stap.startsWith("evaluatie-")).sort((a, b) => a.gedaan.localeCompare(b.gedaan));
      const laatste = evals.at(-1)?.gedaan ?? pva.gedaan;
      const nr = evals.length + 1;
      for (const [i, e] of evals.entries()) lijst.push({ stap: e.stap, titel: `Voortgangsgesprek ${i + 1}`, wie: "Werkgever en medewerker", dag: 0, uitleg: "Plan van aanpak bijstellen waar nodig.", deadline: e.gedaan, gedaan: e.gedaan, notitie: e.notitie, telaat: false, nu: false });
      const dl = plus(laatste, EVALUATIE_DAGEN);
      lijst.push({ stap: `evaluatie-${nr}`, titel: `Voortgangsgesprek ${nr}`, wie: "Werkgever en medewerker", dag: 0, uitleg: "Minstens elke 6 weken.", deadline: dl, gedaan: undefined, notitie: null, telaat: dl < vandaag, nu: false });
    }
    lijst.sort((a, b) => a.deadline.localeCompare(b.deadline));
    const open = lijst.filter((s) => !s.gedaan);
    const volgende = open[0];
    if (volgende) volgende.nu = true;
    const zichtbaar = lijst.filter((s) => s.gedaan || s.telaat || open.slice(0, 2).includes(s));
    return {
      verlofId: z.id, gebruikerId: m.id, naam: `${m.voornaam} ${m.achternaam}`, vestigingId: m.vestigingIds.find((v) => scope.has(v)), van: z.van, dagen, week: Math.ceil(dagen / 7),
      stappen: zichtbaar, volgende: volgende && { titel: volgende.titel, deadline: volgende.deadline, telaat: volgende.telaat, stap: volgende.stap },
    };
  }).sort((a, b) => b.dagen - a.dagen);
}

export interface VerzuimCijfers { id: string; naam: string; mensen: number; pct: number; frequentie: number; gemDuur: number | null; lopend: number; meldingen: number }

/**
 * Kerncijfers over een periode (standaard 12 maanden):
 * verzuimpercentage = ziektedagen / beschikbare kalenderdagen; meldingsfrequentie = meldingen per medewerker;
 * gemiddelde duur van afgesloten meldingen in kalenderdagen.
 */
export async function verzuimCijfers(org: Org, u: Gebruiker, maanden = 12) {
  const db = await getDb();
  const scope = scopeVestigingen(org, u);
  const vandaag = isoDatum(new Date());
  const start = (() => { const d = new Date(); d.setMonth(d.getMonth() - maanden); return isoDatum(d); })();
  const periode = dagenTussen(start, vandaag) + 1;
  const mensen = org.gebruikers.filter((g) => g.rol !== "hq" && g.vestigingIds.some((v) => scope.includes(v)));
  const ziek = mensen.length ? await db.select().from(t.verlof).where(and(eq(t.verlof.type, "ziek"), inArray(t.verlof.gebruikerId, mensen.map((m) => m.id)), or(isNull(t.verlof.tot), gte(t.verlof.tot, start)))) : [];
  const cijfers = (id: string, naam: string, ids: Set<string>): VerzuimCijfers => {
    const rs = ziek.filter((z) => ids.has(z.gebruikerId));
    const dagen = rs.reduce((s, z) => s + Math.max(0, dagenTussen(z.van < start ? start : z.van, z.tot ?? vandaag) + 1), 0);
    const afgesloten = rs.filter((z) => z.tot && z.van >= start);
    return {
      id, naam, mensen: ids.size, meldingen: rs.filter((z) => z.van >= start).length, lopend: rs.filter((z) => !z.tot).length,
      pct: ids.size ? Math.round((dagen / (ids.size * periode)) * 1000) / 10 : 0,
      frequentie: ids.size ? Math.round((rs.filter((z) => z.van >= start).length / ids.size) * 100) / 100 : 0,
      gemDuur: afgesloten.length ? Math.round((afgesloten.reduce((s, z) => s + dagenTussen(z.van, z.tot!) + 1, 0) / afgesloten.length) * 10) / 10 : null,
    };
  };
  const perVestiging = org.vestigingen.filter((v) => scope.includes(v.id)).map((v) => cijfers(v.id, v.naam, new Set(mensen.filter((m) => m.vestigingIds.includes(v.id)).map((m) => m.id))));
  const totaal = cijfers("totaal", u.rol === "hq" ? "Hele keten" : "Jouw vestigingen", new Set(mensen.map((m) => m.id)));
  // Signaal: 3 of meer meldingen in 12 maanden is reden voor een gesprek over frequent verzuim
  const jaarStart = (() => { const d = new Date(); d.setFullYear(d.getFullYear() - 1); return isoDatum(d); })();
  const frequent = mensen.map((m) => ({ m, n: ziek.filter((z) => z.gebruikerId === m.id && z.van >= jaarStart).length })).filter((x) => x.n >= 3)
    .map((x) => ({ gebruikerId: x.m.id, naam: `${x.m.voornaam} ${x.m.achternaam}`, meldingen: x.n }));
  return { totaal, perVestiging, frequent, maanden };
}
