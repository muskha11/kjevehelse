import { AlertTriangle, Info, Lightbulb } from "lucide-react";
import type * as React from "react";

import { cn } from "@/lib/utils";

const styles = {
  info: { box: "border-info-border bg-info text-info-foreground", Icon: Info },
  warning: { box: "border-warning-border bg-warning text-warning-foreground", Icon: AlertTriangle },
  tip: { box: "border-tip-border bg-tip text-tip-foreground", Icon: Lightbulb },
} as const;

export type CalloutVariant = keyof typeof styles;

/** Coloured note box. The icon is decorative; `label` gives the variant meaning in text too. */
export function Callout({
  variant,
  label,
  className,
  children,
}: {
  variant: CalloutVariant;
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  const { box, Icon } = styles[variant];
  return (
    <aside className={cn("not-prose my-6 flex gap-3 rounded-xl border p-4 sm:p-5", box, className)}>
      <Icon aria-hidden="true" className="mt-1 size-5 shrink-0" />
      <div className="min-w-0 [&_a]:font-semibold [&_a]:underline [&>*+*]:mt-3">
        <p className="sr-only">{label}:</p>
        {children}
      </div>
    </aside>
  );
}
