/**
 * Core Kunnskapssenter topics. Slugs are fixed (they are linked from navigation and
 * the homepage); titles and content are edited in the admin panel.
 */
export const TOPICS = [
  { slug: "hva-er-tmd", icon: "CircleHelp" },
  { slug: "symptomer", icon: "Activity" },
  { slug: "arsaker", icon: "Layers" },
  { slug: "diagnose", icon: "Stethoscope" },
  { slug: "behandling", icon: "HeartPulse" },
  { slug: "egenbehandling", icon: "HandHeart" },
  { slug: "nar-oppsoke-hjelp", icon: "Siren" },
  { slug: "barn-og-unge", icon: "Baby" },
  { slug: "tanngnissing", icon: "Moon" },
  { slug: "stress-og-sovn", icon: "BedDouble" },
] as const;

export type TopicSlug = (typeof TOPICS)[number]["slug"];

/** Topics shown as homepage quick links (brief §4). */
export const QUICK_LINK_TOPICS: readonly TopicSlug[] = [
  "symptomer",
  "arsaker",
  "diagnose",
  "behandling",
  "egenbehandling",
];

export function isTopicSlug(slug: string): slug is TopicSlug {
  return TOPICS.some((t) => t.slug === slug);
}
