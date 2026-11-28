"use server";

import { revalidatePath } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { mag, scopeVestigingen } from "./access";
import { audit } from "./audit";
import { getDb } from "./db/client";
import * as t from "./db/schema";
import { isoDatum } from "./personeel/sjablonen";
import { vereisGebruiker } from "./session";
import { POORTWACHTER } from "./verzuim";

type Res = { fout?: string; ok?: boolean };
const tekst = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const klaar = () => revalidatePath("/", "layout");

/** Werkgeverszijde: alleen wie verzuim mag beheren én de medewerker in zijn vestiging(en) heeft. HQ ziet cijfers, geen dossiers. */
async function werkgever(gebruikerId: string) {
  const s = await vereisGebruiker();
  if (!mag(s.org, s.u, "verzuim") || s.u.rol === "hq") throw new Error("Geen rechten voor verzuimbegeleiding");
  const m = s.org.gebruikers.find((g) => g.id === gebruikerId);
  const scope = scopeVestigingen(s.org, s.u);
  if (!m || !m.vestigingIds.some((v) => scope.includes(v))) throw new Error("Niet in jouw vestiging(en)");
  return { ...s, m };
}

export async function vinkStapAf(verlofId: string, stap: string, _: unknown, fd: FormData): Promise<Res> {
  const db = await getDb();
  const [z] = await db.select().from(t.verlof).where(and(eq(t.verlof.id, verlofId), eq(t.verlof.type, "ziek")));
  if (!z) return { fout: "Ziekmelding niet gevonden." };
  const { u, m } = await werkgever(z.gebruikerId);
  if (!POORTWACHTER.some((p) => p.stap === stap) && !/^evaluatie-\d{1,2}$/.test(stap)) return { fout: "Onbekende stap." };
  const datum = tekst(fd, "datum") || isoDatum(new Date());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datum) || datum < z.van) return { fout: "Datum ligt vóór de ziekmelding." };
  const notitie = tekst(fd, "notitie").slice(0, 300) || null;
  await db.insert(t.verzuimStap).values({ verlofId, stap, gedaan: datum, door: u.id, notitie }).onConflictDoUpdate({ target: [t.verzuimStap.verlofId, t.verzuimStap.stap], set: { gedaan: datum, notitie, door: u.id } });
  await audit(u.id, "Verzuimstap vastgelegd", `${m.voornaam} ${m.achternaam} · ${stap} · ${datum}`);
  klaar();
  return { ok: true };
}

/** Leiding meldt iemand ziek (bijvoorbeeld na een telefoontje). */
export async function meldZiekNamens(_: unknown, fd: FormData): Promise<Res> {
  const gebruikerId = tekst(fd, "medewerker");
  const { u, m } = await werkgever(gebruikerId);
  const van = tekst(fd, "van") || isoDatum(new Date());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(van)) return { fout: "Ongeldige datum." };
  const db = await getDb();
  const lopend = await db.select().from(t.verlof).where(and(eq(t.verlof.gebruikerId, gebruikerId), eq(t.verlof.type, "ziek"), isNull(t.verlof.tot)));
  if (lopend.length) return { fout: `${m.voornaam} is al ziek gemeld.` };
  await db.insert(t.verlof).values({ id: `vl-${crypto.randomUUID().slice(0, 10)}`, gebruikerId, type: "ziek", van, status: "goedgekeurd", behandeldDoor: u.id });
  await audit(u.id, "Ziek gemeld namens medewerker", `${m.voornaam} ${m.achternaam} · vanaf ${van}`);
  klaar();
  return { ok: true };
}

export async function meldBeterNamens(verlofId: string, _: unknown, fd: FormData): Promise<Res> {
  const db = await getDb();
  const [z] = await db.select().from(t.verlof).where(and(eq(t.verlof.id, verlofId), eq(t.verlof.type, "ziek"), isNull(t.verlof.tot)));
  if (!z) return { fout: "Geen lopende ziekmelding." };
  const { u, m } = await werkgever(z.gebruikerId);
  const tot = tekst(fd, "tot") || isoDatum(new Date());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tot) || tot < z.van) return { fout: "Hersteldatum ligt vóór de ziekmelding." };
  await db.update(t.verlof).set({ tot }).where(eq(t.verlof.id, verlofId));
  await audit(u.id, "Hersteld gemeld", `${m.voornaam} ${m.achternaam} · per ${tot}`);
  klaar();
  return { ok: true };
}
