import {
  Activity,
  Baby,
  BedDouble,
  CircleHelp,
  HandHeart,
  HeartPulse,
  Layers,
  type LucideIcon,
  Moon,
  Siren,
  Stethoscope,
} from "lucide-react";

import type { TOPIC_ICON_NAMES } from "@/lib/validation/content";

/** Keyed by the names admins can choose, so the two lists cannot drift apart. */
const ICONS: Record<(typeof TOPIC_ICON_NAMES)[number], LucideIcon> = {
  Activity,
  Baby,
  BedDouble,
  CircleHelp,
  HandHeart,
  HeartPulse,
  Layers,
  Moon,
  Siren,
  Stethoscope,
};

/** Decorative topic icon; unknown names fall back to a neutral icon. */
export function TopicIcon({
  name,
  className,
}: {
  name: string | null | undefined;
  className?: string;
}) {
  const Icon = (name && ICONS[name as keyof typeof ICONS]) || CircleHelp;
  return <Icon aria-hidden="true" className={className} />;
}
