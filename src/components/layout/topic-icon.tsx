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

const ICONS: Record<string, LucideIcon> = {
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
  const Icon = (name && ICONS[name]) || CircleHelp;
  return <Icon aria-hidden="true" className={className} />;
}
