"use client";

import { Link2, Printer } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

/** Print and copy-link. No third-party share buttons (they would load tracking scripts). */
export function PageActions() {
  const t = useTranslations("content");
  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      <Button variant="ghost" size="sm" onClick={() => window.print()}>
        <Printer aria-hidden="true" />
        {t("print")}
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => {
          void navigator.clipboard
            .writeText(window.location.href)
            .then(() => toast.success(t("linkCopied")));
        }}
      >
        <Link2 aria-hidden="true" />
        {t("copyLink")}
      </Button>
    </div>
  );
}
