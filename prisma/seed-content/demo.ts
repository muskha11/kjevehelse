/**
 * Demo-only content (`npm run db:seed -- --demo`). Names make it obvious that these are not
 * real people; references are explicit placeholders, never invented citations.
 */
export const DEMO_PROFESSIONALS = [
  {
    key: "demo-tannlege",
    name: "Demo Tannlege",
    email: "demo-tannlege@example.test",
    profession: "TANNLEGE" as const,
    title: "Tannlege (demo)",
    workplace: "Demo Tannklinikk",
    city: "Oslo",
    specialties: ["Kjeveleddsplager", "Bittskinner"],
    languages: ["Norsk", "Engelsk"],
    bio: "Dette er en demoprofil for lokal utvikling. Teksten beskriver ikke en virkelig person.",
  },
  {
    key: "demo-fysioterapeut",
    name: "Demo Fysioterapeut",
    email: "demo-fysioterapeut@example.test",
    profession: "FYSIOTERAPEUT" as const,
    title: "Fysioterapeut (demo)",
    workplace: "Demo Fysioterapi",
    city: "Bergen",
    specialties: ["Kjeve- og nakkeplager", "Øvelsesbehandling"],
    languages: ["Norsk"],
    bio: "Dette er en demoprofil for lokal utvikling. Teksten beskriver ikke en virkelig person.",
  },
];

export const PLACEHOLDER_REFERENCES = [
  {
    key: "kilde1",
    authors: "[PLASSHOLDER] Forfatter A",
    title: "[KILDE MÅ LEGGES TIL] Tittel på fagartikkel",
  },
  {
    key: "kilde2",
    authors: "[PLASSHOLDER] Forfatter B",
    title: "[KILDE MÅ LEGGES TIL] Tittel på retningslinje",
  },
];
