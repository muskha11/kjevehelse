import { getTranslations } from "next-intl/server";

import type { DiffOp } from "@/lib/diff";
import { cn } from "@/lib/utils";

/** Renders a block diff. Changes are announced by text, not only by colour. */
export async function DiffView({ label, ops }: { label: string; ops: readonly DiffOp[] }) {
  const t = await getTranslations("admin.review");
  if (!ops.some((o) => o.type !== "same")) return null;
  return (
    <div>
      <h3 className="mb-2 text-base">{label}</h3>
      <ul className="space-y-1 text-sm">
        {ops.map((op, i) =>
          op.type === "same" ? (
            <li key={i} className="px-3 py-1 text-muted-foreground">
              {op.text}
            </li>
          ) : (
            <li
              key={i}
              className={cn(
                "rounded border-l-4 px-3 py-1",
                op.type === "added"
                  ? "border-tip-border bg-tip text-tip-foreground"
                  : "border-danger-border bg-danger text-danger-foreground line-through",
              )}
            >
              <span className="mr-2 font-semibold no-underline">
                {op.type === "added" ? `${t("added")}:` : `${t("removed")}:`}
              </span>
              {op.text}
            </li>
          ),
        )}
      </ul>
    </div>
  );
}
