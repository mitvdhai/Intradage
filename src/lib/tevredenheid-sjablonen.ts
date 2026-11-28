import type { EnqueteVraag } from "./db/schema";

// Vaste vragenlijsten, zodat metingen en vestigingen eerlijk te vergelijken zijn.

export type MetingSoort = "mto" | "pulse" | "onboarding" | "exit";
export const SOORT_LABEL: Record<MetingSoort, string> = { mto: "Tevredenheidsonderzoek", pulse: "Pulsmeting", onboarding: "Eerste maand", exit: "Vertrek" };

export const THEMAS = ["Werkplezier", "Team", "Leidinggevende", "Rooster en werkdruk", "Ontwikkeling", "Waardering", "Werkplek en veiligheid"] as const;
export type Thema = (typeof THEMAS)[number];

const s5 = (id: string, thema: Thema, tekst: string): EnqueteVraag => ({ id, type: "schaal", tekst, min: 1, max: 5, labels: ["Helemaal oneens", "Helemaal eens"], thema });
const ENPS: EnqueteVraag = { id: "enps", type: "schaal", tekst: "Hoe waarschijnlijk is het dat je ons als werkgever aanraadt aan een vriend(in)?", min: 0, max: 10, labels: ["Zeker niet", "Zeker wel"] };

export const SJABLONEN: Record<MetingSoort, { titel: string; intro: string; vragen: EnqueteVraag[] }> = {
  mto: {
    titel: "Tevredenheidsonderzoek",
    intro: "Duurt ongeveer 4 minuten en is anoniem: we zien alleen uitkomsten van groepen van 5 of meer.",
    vragen: [
      s5("plezier", "Werkplezier", "Ik ga meestal met plezier naar mijn werk."),
      s5("trots", "Werkplezier", "Ik ben trots op waar ik werk."),
      s5("team", "Team", "Ik kan rekenen op mijn collega's."),
      s5("sfeer", "Team", "De sfeer in mijn team is goed."),
      s5("lg-steun", "Leidinggevende", "Mijn leidinggevende helpt me als dat nodig is."),
      s5("lg-luistert", "Leidinggevende", "Mijn leidinggevende luistert naar mijn ideeën."),
      s5("rooster", "Rooster en werkdruk", "Mijn rooster past goed bij mijn school of privéleven."),
      s5("druk", "Rooster en werkdruk", "De drukte tijdens een dienst is goed te doen."),
      s5("leren", "Ontwikkeling", "Ik leer genoeg om mijn werk goed te doen."),
      s5("groei", "Ontwikkeling", "Ik zie kansen om door te groeien."),
      s5("gezien", "Waardering", "Ik voel me gewaardeerd voor wat ik doe."),
      s5("loon", "Waardering", "Mijn loon is eerlijk voor het werk dat ik doe."),
      s5("veilig", "Werkplek en veiligheid", "Ik voel me veilig op mijn werk, ook bij lastige klanten."),
      s5("spullen", "Werkplek en veiligheid", "Apparatuur en spullen zijn op orde."),
      ENPS,
      { id: "goed", type: "open", tekst: "Wat gaat er goed?" },
      { id: "beter", type: "open", tekst: "Wat zou jij als eerste veranderen?" },
    ],
  },
  pulse: {
    titel: "Pulsmeting",
    intro: "Vijf korte vragen, anoniem. Kost minder dan een minuut.",
    vragen: [
      s5("plezier", "Werkplezier", "Ik ga meestal met plezier naar mijn werk."),
      s5("lg-steun", "Leidinggevende", "Mijn leidinggevende helpt me als dat nodig is."),
      s5("druk", "Rooster en werkdruk", "De drukte tijdens een dienst is goed te doen."),
      s5("gezien", "Waardering", "Ik voel me gewaardeerd voor wat ik doe."),
      ENPS,
      { id: "beter", type: "open", tekst: "Eén ding dat beter kan?" },
    ],
  },
  onboarding: {
    titel: "Hoe was je eerste maand?",
    intro: "Je werkt nu een maand bij ons. Hoe ging het? Anoniem, 1 minuut.",
    vragen: [
      s5("welkom", "Team", "Ik voelde me welkom in mijn eerste week."),
      s5("uitleg", "Ontwikkeling", "Ik kreeg genoeg uitleg om mijn werk goed te doen."),
      s5("lg-steun", "Leidinggevende", "Ik weet bij wie ik terecht kan met vragen."),
      ENPS,
      { id: "beter", type: "open", tekst: "Wat had je eerste maand beter gemaakt?" },
    ],
  },
  exit: {
    titel: "Even terugkijken",
    intro: "Jammer dat je gaat. Wil je ons helpen beter te worden? Anoniem, 2 minuten.",
    vragen: [
      { id: "reden", type: "keuze", tekst: "Wat is de belangrijkste reden dat je vertrekt?", opties: ["School of studie", "Verhuizing", "Ander werk met meer uren of loon", "Rooster", "Sfeer of leidinggevende", "Werkdruk", "Anders"] },
      s5("plezier", "Werkplezier", "Ik heb hier met plezier gewerkt."),
      s5("lg-steun", "Leidinggevende", "Mijn leidinggevende hielp me als dat nodig was."),
      ENPS,
      { id: "beter", type: "open", tekst: "Wat zou je ons meegeven?" },
    ],
  },
};

