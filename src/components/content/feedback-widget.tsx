"use client";

import { ThumbsDown, ThumbsUp } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { useLocalStorageValue, writeLocalStorage } from "@/lib/use-local-storage";
import { submitFeedbackAction } from "@/server/actions/public";

const STORAGE_KEY = "kh-feedback";

function parseList(raw: string | null): string[] {
  try {
    const v: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** "Was this helpful?" — anonymous, no cookie. Device memory only hides the buttons after voting. */
export function FeedbackWidget({ kind, id }: { kind: "article" | "page"; id: string }) {
  const t = useTranslations("feedback");
  const target = `${kind}:${id}`;
  const stored = useLocalStorageValue(STORAGE_KEY);
  const [result, setResult] = useState<"thanks" | "already" | null>(null);
  const [pending, startTransition] = useTransition();
  const state = result ?? (parseList(stored).includes(target) ? "already" : "idle");

  const vote = (helpful: boolean) =>
    startTransition(async () => {
      const outcome = await submitFeedbackAction({ kind, id, helpful });
      writeLocalStorage(STORAGE_KEY, JSON.stringify([...parseList(stored), target].slice(-200)));
      setResult(outcome === "duplicate" ? "already" : "thanks");
    });

  return (
    <section
      aria-labelledby="feedback-title"
      className="mt-12 rounded-xl border border-border bg-surface p-5 print:hidden"
    >
      <div aria-live="polite">
        {state === "idle" ? (
          <div className="flex flex-wrap items-center gap-4">
            <h2 id="feedback-title" className="text-base font-semibold">
              {t("question")}
            </h2>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={pending} onClick={() => vote(true)}>
                <ThumbsUp aria-hidden="true" />
                {t("yes")}
              </Button>
              <Button variant="outline" size="sm" disabled={pending} onClick={() => vote(false)}>
                <ThumbsDown aria-hidden="true" />
                {t("no")}
              </Button>
            </div>
          </div>
        ) : (
          <p id="feedback-title" className="font-semibold">
            {t(state === "thanks" ? "thanks" : "already")}
          </p>
        )}
      </div>
    </section>
  );
}
