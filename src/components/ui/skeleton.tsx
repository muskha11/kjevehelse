import type * as React from "react";

import { cn } from "@/lib/utils";

/** Loading placeholder. Hidden from assistive tech; pair with an aria-live/aria-busy region. */
export function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      aria-hidden="true"
      className={cn("animate-pulse rounded-md bg-muted motion-reduce:animate-none", className)}
      {...props}
    />
  );
}
