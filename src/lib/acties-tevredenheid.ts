"use server";

import { revalidatePath } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { isHQ, mag, scopeVestigingen } from "./access";
import { audit } from "./audit";
import { getDb } from "./db/client";
import * as t from "./db/schema";
import { SJABLONEN, type MetingSoort, THEMAS } from "./tevredenheid";
import { vereisGebruiker } from "./session";
import type { Doelgroep } from "./types";

type Res = { fout?: string; ok?: boolean; info?: string };
const id = (p: string) => `${p}-${crypto.randomUUID().slice(0, 10)}`;
const tekst = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const klaar = () => revalidatePath("/", "layout");
const isDatum = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

/** Start een meting uit een sjabloon. HQ: hele keten of een selectie; franchisenemer: alleen eigen vestigingen. */
export async function startMeting(_: unknown, fd: FormData): Promise<Res> {
  const { u, org } = await vereisGebruiker();
  if (!mag(org, u, "tevredenheid")) return { fout: "Geen rechten om metingen te starten." };
  const soort = tekst(fd, "soort") as MetingSoort;
  if (!["mto", "pulse", "onboarding", "exit"].includes(soort)) return { fout: "Kies een soort meting." };
  if (soort !== "pulse" && !isHQ(u)) return { fout: "Alleen het hoofdkantoor start een tevredenheidsonderzoek of doorlopende meting." };
  const sj = SJABLONEN[soort];
  const scope = scopeVestigingen(org, u);
  const gekozen = fd.getAll("vestiging").map(String).filter((v) => scope.includes(v));
  const doelgroep: Doelgroep = isHQ(u) && !gekozen.length ? {} : { vestigingIds: gekozen.length ? gekozen : scope };
  const dagen = Math.min(60, Math.max(3, Number(tekst(fd, "dagen")) || 14));
  const doorlopend = soort === "onboarding" || soort === "exit";
  const db = await getDb();
  if (doorlopend) {
    const [al] = await db.select().from(t.enquete).where(and(eq(t.enquete.meting, soort), isNull(t.enquete.sluit)));
    if (al) return { fout: `Er loopt al een doorlopende meting "${sj.titel}".` };
  }
  const titel = tekst(fd, "titel") || `${sj.titel} ${new Date().toLocaleDateString("nl-NL", { month: "long", year: "numeric" })}`;
  await db.insert(t.enquete).values({
    id: id("e"), titel, intro: sj.intro, type: soort === "pulse" ? "pulse" : "survey", meting: soort, vragen: sj.vragen, doelgroep, anoniem: true,
    gemaaktDoor: u.id, sluit: doorlopend ? null : new Date(Date.now() + dagen * 864e5),
  });
  await audit(u.id, "Tevredenheidsmeting gestart", `${titel} · ${doorlopend ? "doorlopend" : `${dagen} dagen`}`);
  klaar();
  return { ok: true };
}

export async function sluitMeting(enqueteId: string): Promise<void> {
  const { u, org } = await vereisGebruiker();
  if (!mag(org, u, "tevredenheid") || !isHQ(u)) throw new Error("Geen rechten");
  const db = await getDb();
  await db.update(t.enquete).set({ sluit: new Date() }).where(eq(t.enquete.id, enqueteId));
  await audit(u.id, "Tevredenheidsmeting gesloten", enqueteId);
  klaar();
}

/** Actie op het actieplan. Vestiging leeg = keten (alleen HQ). */
export async function voegActieToe(enqueteId: string | null, _: unknown, fd: FormData): Promise<Res> {
  const { u, org } = await vereisGebruiker();
  if (!mag(org, u, "tevredenheid")) return { fout: "Geen rechten." };
  const vestigingId = tekst(fd, "vestiging") || null;
  if (vestigingId ? !scopeVestigingen(org, u).includes(vestigingId) : !isHQ(u)) return { fout: "Kies een van je eigen vestigingen." };
  const thema = tekst(fd, "thema"), tekstActie = tekst(fd, "tekst"), deadline = tekst(fd, "deadline");
  if (!(THEMAS as readonly string[]).includes(thema) || tekstActie.length < 5) return { fout: "Kies een thema en beschrijf de actie." };
  if (deadline && !isDatum(deadline)) return { fout: "Ongeldige datum." };
  const db = await getDb();
  await db.insert(t.tevredenheidActie).values({ id: id("ta"), enqueteId, vestigingId, thema, tekst: tekstActie.slice(0, 400), eigenaarId: tekst(fd, "eigenaar") || u.id, deadline: deadline || null, gedeeld: fd.get("gedeeld") === "on" });
  await audit(u.id, "Actie tevredenheid toegevoegd", `${thema}: ${tekstActie.slice(0, 80)}`);
  klaar();
  return { ok: true };
}

export async function zetActie(actieId: string, wijziging: { status?: "open" | "bezig" | "klaar"; gedeeld?: boolean }): Promise<void> {
  const { u, org } = await vereisGebruiker();
  if (!mag(org, u, "tevredenheid")) throw new Error("Geen rechten");
  const db = await getDb();
  const [a] = await db.select().from(t.tevredenheidActie).where(eq(t.tevredenheidActie.id, actieId));
  if (!a || (a.vestigingId ? !scopeVestigingen(org, u).includes(a.vestigingId) : !isHQ(u))) throw new Error("Niet gevonden");
  await db.update(t.tevredenheidActie).set(wijziging).where(eq(t.tevredenheidActie.id, actieId));
  await audit(u.id, "Actie tevredenheid bijgewerkt", `${a.tekst.slice(0, 60)} · ${JSON.stringify(wijziging)}`);
  klaar();
}
