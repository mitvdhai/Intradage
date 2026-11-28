import "server-only";
import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { scopeVestigingen } from "./access";
import { ANONIMITEITSDREMPEL, type Enquete } from "./betrokkenheid";
import { getDb } from "./db/client";
import * as t from "./db/schema";
import type { Org } from "./org";
import type { Gebruiker } from "./types";

// ---------------------------------------------------------------------------
// Tevredenheid: metingen (MTO, puls, onboarding, exit), uitslag per vestiging
// met een anonimiteitsdrempel, trends en actieplannen.
// ---------------------------------------------------------------------------

export { SJABLONEN, SOORT_LABEL, THEMAS, type MetingSoort, type Thema } from "./tevredenheid-sjablonen";
import type { Thema } from "./tevredenheid-sjablonen";

export async function vertrektBinnenkort(gebruikerId: string) {
  const db = await getDb();
  const [g] = await db.select({ uit: t.gebruiker.uitDienstPer }).from(t.gebruiker).where(eq(t.gebruiker.id, gebruikerId));
  return !!g?.uit;
}

export async function metingen() {
  const db = await getDb();
  return db.select().from(t.enquete).where(isNotNull(t.enquete.meting)).orderBy(desc(t.enquete.opent));
}

const gem = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);
function enpsVan(xs: number[]) {
  if (!xs.length) return null;
  const p = xs.filter((x) => x >= 9).length, c = xs.filter((x) => x <= 6).length;
  return Math.round(((p - c) / xs.length) * 100);
}

export interface Groep { id: string; naam: string; n: number; teWeinig: boolean; themas: Partial<Record<Thema, number | null>>; enps: number | null; }

/** Uitslag van één meting: keten (binnen jouw zicht) en per vestiging. Groepen onder de drempel tonen geen cijfers. */
export async function uitslag(org: Org, u: Gebruiker, e: Enquete) {
  const db = await getDb();
  const scope = new Set(scopeVestigingen(org, u));
  const alle = await db.select().from(t.enqueteAntwoord).where(eq(t.enqueteAntwoord.enqueteId, e.id));
  const rijen = alle.filter((r) => !r.vestigingId || scope.has(r.vestigingId));
  const themasIn = [...new Set(e.vragen.flatMap((q) => (q.type === "schaal" && q.thema ? [q.thema as Thema] : [])))];
  const groep = (id: string, naam: string, rs: typeof rijen): Groep => {
    const teWeinig = rs.length < ANONIMITEITSDREMPEL;
    const themas: Partial<Record<Thema, number | null>> = {};
    if (!teWeinig) for (const th of themasIn) {
      const ids = e.vragen.filter((q) => q.type === "schaal" && q.thema === th).map((q) => q.id);
      themas[th] = gem(rs.flatMap((r) => ids.map((qid) => r.antwoorden[qid]).filter((x): x is number => typeof x === "number")));
    }
    const enps = teWeinig ? null : enpsVan(rs.map((r) => r.antwoorden.enps).filter((x): x is number => typeof x === "number"));
    return { id, naam, n: rs.length, teWeinig, themas, enps };
  };
  const vestigingen = org.vestigingen.filter((v) => scope.has(v.id))
    .map((v) => groep(v.id, v.naam, rijen.filter((r) => r.vestigingId === v.id)))
    .filter((g) => g.n > 0);
  const totaal = groep("totaal", u.rol === "hq" ? "Hele keten" : "Jouw vestigingen", rijen);
  // Open antwoorden alleen op het totaal en alleen boven de drempel
  const open = totaal.teWeinig ? [] : e.vragen.filter((q) => q.type === "open").map((q) => ({ vraag: q.tekst, antwoorden: rijen.map((r) => r.antwoorden[q.id]).filter((x): x is string => typeof x === "string" && x.trim() !== "") }));
  const keuze = totaal.teWeinig ? [] : e.vragen.flatMap((q) => q.type === "keuze" ? [{ vraag: q.tekst, verdeling: q.opties.map((o) => ({ label: o, aantal: rijen.filter((r) => r.antwoorden[q.id] === o).length })) }] : []);
  return { themas: themasIn, totaal, vestigingen, open, keuze };
}

/** Respons: deelnemers t.o.v. wie de meting kreeg (binnen jouw zicht). */
export async function respons(org: Org, u: Gebruiker, e: Enquete) {
  const db = await getDb();
  const scope = new Set(scopeVestigingen(org, u));
  const doel = org.gebruikers.filter((g) => g.rol !== "hq" && g.vestigingIds.some((v) => scope.has(v)) && (!e.doelgroep.vestigingIds?.length || g.vestigingIds.some((v) => e.doelgroep.vestigingIds!.includes(v))));
  const deel = doel.length ? await db.select().from(t.enqueteDeelname).where(and(eq(t.enqueteDeelname.enqueteId, e.id), inArray(t.enqueteDeelname.gebruikerId, doel.map((g) => g.id)))) : [];
  return { doel: doel.length, deel: deel.length, pct: doel.length ? Math.round((deel.length / doel.length) * 100) : 0 };
}

/** Vorige meting van dezelfde soort, voor de trend. */
export function vorigeVan(alle: Enquete[], e: Enquete) {
  return alle.filter((x) => x.meting === e.meting && x.id !== e.id && x.opent < e.opent).sort((a, b) => b.opent.getTime() - a.opent.getTime())[0];
}

export async function acties(org: Org, u: Gebruiker, filter: { enqueteId?: string; alleenGedeeld?: boolean; vestigingIds?: string[] } = {}) {
  const db = await getDb();
  const scope = new Set(filter.vestigingIds ?? scopeVestigingen(org, u));
  const rijen = await db.select().from(t.tevredenheidActie).orderBy(desc(t.tevredenheidActie.aangemaakt));
  return rijen.filter((a) => (!filter.enqueteId || a.enqueteId === filter.enqueteId) && (!filter.alleenGedeeld || a.gedeeld) && (!a.vestigingId || scope.has(a.vestigingId)));
}
