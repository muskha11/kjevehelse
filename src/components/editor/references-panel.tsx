"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatReferenceText } from "@/lib/references";
import { parseIdentifier, type ReferenceInput, referenceSchema } from "@/lib/validation/reference";

/** Readable, stable citation key: first author + year, made unique. */
export function referenceKey(
  ref: Pick<ReferenceInput, "authors" | "year">,
  taken: readonly string[],
): string {
  const surname =
    ref.authors
      .split(/[,\s]/)[0]
      ?.normalize("NFKD")
      .replace(/[^a-z0-9]/gi, "")
      .toLowerCase()
      .slice(0, 24) || "kilde";
  const base = `${surname}${ref.year ?? ""}`;
  let key = base;
  for (let i = 2; taken.includes(key); i++) key = `${base}-${i}`;
  return key;
}

type Draft = Record<
  "authors" | "title" | "journal" | "year" | "volume" | "issue" | "pages" | "doi" | "pmid" | "url",
  string
>;
const EMPTY: Draft = {
  authors: "",
  title: "",
  journal: "",
  year: "",
  volume: "",
  issue: "",
  pages: "",
  doi: "",
  pmid: "",
  url: "",
};

function toDraft(r: Omit<ReferenceInput, "key">): Draft {
  return Object.fromEntries(
    Object.keys(EMPTY).map((k) => [k, String(r[k as keyof typeof r] ?? "")]),
  ) as Draft;
}

function fromDraft(d: Draft, key: string): ReferenceInput | null {
  const v = (s: string) => (s.trim() ? s.trim() : undefined);
  const parsed = referenceSchema.safeParse({
    key,
    authors: d.authors,
    title: d.title,
    journal: v(d.journal),
    year: d.year.trim() ? Number(d.year) : undefined,
    volume: v(d.volume),
    issue: v(d.issue),
    pages: v(d.pages),
    doi: v(d.doi)?.toLowerCase(),
    pmid: v(d.pmid),
    url: v(d.url),
  });
  return parsed.success ? parsed.data : null;
}

export function ReferencesPanel({
  references,
  citedCounts,
  onChange,
}: {
  references: ReferenceInput[];
  citedCounts: ReadonlyMap<string, number>;
  onChange: (refs: ReferenceInput[]) => void;
}) {
  const t = useTranslations("editor.references");
  const [identifier, setIdentifier] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [form, setForm] = useState<{ key: string | null; draft: Draft } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  async function lookup() {
    setMessage(null);
    if (!parseIdentifier(identifier)) return setMessage(t("invalidIdentifier"));
    setBusy(true);
    try {
      const res = await fetch("/api/references/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier }),
      });
      const data = (await res.json()) as {
        reference?: Omit<ReferenceInput, "key"> | null;
        error?: string;
      };
      if (!res.ok)
        return setMessage(data.error === "identifier" ? t("invalidIdentifier") : t("unavailable"));
      if (!data.reference) return setMessage(data.error ? t("unavailable") : t("notFound"));
      // Let the author check the fetched data before it is added.
      setForm({ key: null, draft: toDraft(data.reference) });
      setIdentifier("");
    } catch {
      setMessage(t("unavailable"));
    } finally {
      setBusy(false);
    }
  }

  function save() {
    if (!form) return;
    const key =
      form.key ??
      referenceKey(
        { authors: form.draft.authors, year: Number(form.draft.year) || undefined },
        references.map((r) => r.key),
      );
    const ref = fromDraft(form.draft, key);
    if (!ref) return setFormError(t("required"));
    onChange(
      form.key ? references.map((r) => (r.key === form.key ? ref : r)) : [...references, ref],
    );
    setForm(null);
    setFormError(null);
  }

  const field = (
    name: keyof Draft,
    label: string,
    props: React.ComponentProps<typeof Input> = {},
  ) =>
    form && (
      <div>
        <Label htmlFor={`ref-${name}`}>{label}</Label>
        <Input
          id={`ref-${name}`}
          value={form.draft[name]}
          onChange={(e) => setForm({ ...form, draft: { ...form.draft, [name]: e.target.value } })}
          {...props}
        />
      </div>
    );

  return (
    <section aria-labelledby="refs-title" className="rounded-xl border border-border p-4">
      <h2 id="refs-title" className="text-lg font-bold">
        {t("title")}
      </h2>
      <p className="mt-1 mb-4 text-sm text-muted-foreground">{t("lead")}</p>

      {references.length === 0 ? (
        <p className="mb-4 text-sm">{t("empty")}</p>
      ) : (
        <ol className="mb-4 space-y-3">
          {references.map((r) => {
            const cited = citedCounts.get(r.key) ?? 0;
            return (
              <li key={r.key} className="rounded-lg bg-muted/50 p-3 text-sm">
                <p>{formatReferenceText(r)}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {r.key} · {t("citedTimes", { count: cited })}
                </p>
                <div className="mt-2 flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setForm({ key: r.key, draft: toDraft(r) })}
                  >
                    {t("edit")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      cited > 0
                        ? setMessage(t("removeInUse"))
                        : onChange(references.filter((x) => x.key !== r.key))
                    }
                  >
                    {t("remove")}
                  </Button>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {!form && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-56 flex-1">
            <Label htmlFor="ref-identifier">{t("identifier")}</Label>
            <Input
              id="ref-identifier"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void lookup();
                }
              }}
              aria-describedby="ref-identifier-hint"
            />
            <p id="ref-identifier-hint" className="mt-1.5 text-sm text-muted-foreground">
              {t("identifierHint")}
            </p>
          </div>
          <Button type="button" onClick={() => void lookup()} disabled={busy} className="mb-7">
            {busy ? t("lookingUp") : t("lookup")}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="mb-7"
            onClick={() => setForm({ key: null, draft: EMPTY })}
          >
            {t("manual")}
          </Button>
        </div>
      )}
      <p role="status" aria-live="polite" className="text-sm font-medium">
        {message}
      </p>

      {form && (
        <div className="mt-4 grid gap-3 sm:grid-cols-6">
          <div className="sm:col-span-6">
            {field("authors", t("authors"), { "aria-describedby": "ref-authors-hint" })}
            <p id="ref-authors-hint" className="mt-1.5 text-sm text-muted-foreground">
              {t("authorsHint")}
            </p>
          </div>
          <div className="sm:col-span-6">{field("title", t("refTitle"))}</div>
          <div className="sm:col-span-4">{field("journal", t("journal"))}</div>
          <div className="sm:col-span-2">{field("year", t("year"), { inputMode: "numeric" })}</div>
          <div className="sm:col-span-2">{field("volume", t("volume"))}</div>
          <div className="sm:col-span-2">{field("issue", t("issue"))}</div>
          <div className="sm:col-span-2">{field("pages", t("pages"))}</div>
          <div className="sm:col-span-3">{field("doi", t("doi"))}</div>
          <div className="sm:col-span-3">{field("pmid", t("pmid"), { inputMode: "numeric" })}</div>
          <div className="sm:col-span-6">{field("url", t("url"), { type: "url" })}</div>
          {formError && (
            <p role="alert" className="text-sm font-medium text-danger-foreground sm:col-span-6">
              {formError}
            </p>
          )}
          <div className="flex gap-2 sm:col-span-6">
            <Button type="button" onClick={save}>
              {form.key ? t("save") : t("add")}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setForm(null)}>
              {t("cancel")}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
