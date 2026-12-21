export const PROFESSIONS = [
  "TANNLEGE",
  "KJEVEORTOPED",
  "ORAL_KIRURG",
  "TANNPLEIER",
  "FYSIOTERAPEUT",
  "LEGE",
  "ANNET",
] as const;

export type ProfessionValue = (typeof PROFESSIONS)[number];
