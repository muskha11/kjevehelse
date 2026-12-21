"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { THEME_STORAGE_KEY as STORAGE_KEY } from "./theme-script";

type Theme = "light" | "dark" | "system";
const ORDER: Theme[] = ["system", "light", "dark"];

function apply(theme: Theme) {
  const root = document.documentElement;
  if (theme === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", theme);
}

/** Cycles system → light → dark. Choice is kept in localStorage (no cookie). */
export function ThemeToggle() {
  const t = useTranslations("a11y");
  const [theme, setTheme] = useState<Theme>("system");

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    // Sync React state with the value the pre-paint script already applied.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (stored === "light" || stored === "dark") setTheme(stored);
  }, []);

  const next = ORDER[(ORDER.indexOf(theme) + 1) % ORDER.length] ?? "system";
  const label = { system: t("themeSystem"), light: t("themeLight"), dark: t("themeDark") }[theme];
  const Icon = theme === "dark" ? Moon : theme === "light" ? Sun : Monitor;

  return (
    <button
      type="button"
      onClick={() => {
        setTheme(next);
        if (next === "system") localStorage.removeItem(STORAGE_KEY);
        else localStorage.setItem(STORAGE_KEY, next);
        apply(next);
      }}
      className="inline-flex size-11 items-center justify-center rounded-lg text-foreground hover:bg-muted"
      aria-label={`${t("themeToggle")}: ${label}`}
      title={label}
    >
      <Icon aria-hidden="true" className="size-5" />
    </button>
  );
}
