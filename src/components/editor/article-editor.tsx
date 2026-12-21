"use client";

import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import { Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { CheckCircle2, AlertTriangle, XCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { docToPlainText, wordCount } from "@/lib/editor/analyze";
import { blocksSubmission, submissionChecklist } from "@/lib/editor/checklist";
import { cleanEditorJson } from "@/lib/editor/clean";
import type { DocNode } from "@/lib/editor/schema";
import { dynamicRoute } from "@/lib/route";
import { ARTICLE_LIMITS } from "@/lib/validation/article";
import type { ReferenceInput } from "@/lib/validation/reference";
import {
  deleteArticleAction,
  saveDraftAction,
  submitArticleAction,
} from "@/server/actions/articles";
import type { MediaItem } from "@/server/queries/media";

import {
  CitationDialog,
  EmbedDialog,
  GalleryDialog,
  ImageDialog,
  isAllowedHref,
  LinkDialog,
  VideoDialog,
} from "./dialogs";
import { type DialogRequest, type EditorEnv, EditorEnvContext } from "./editor-context";
import { Callout, Citation, EmbedNode, GalleryNode, ImageNode, VideoNode } from "./nodes";
import { ReferencesPanel } from "./references-panel";
import { Toolbar } from "./toolbar";

export type ArticleEditorProps = {
  articleId: string;
  draft: {
    updatedAt: string;
    title: string;
    summary: string;
    content: DocNode;
    references: ReferenceInput[];
    disclosure: string;
    rightsConfirmed: boolean;
    consentConfirmed: boolean;
  };
  categoryId: string | null;
  tagIds: string[];
  categories: { id: string; name: string }[];
  tags: { id: string; name: string }[];
  media: MediaItem[];
  canSubmit: boolean;
  canDelete: boolean;
};

type Meta = {
  title: string;
  summary: string;
  categoryId: string | null;
  tagIds: string[];
  references: ReferenceInput[];
  disclosure: string;
  rightsConfirmed: boolean;
  consentConfirmed: boolean;
};

type SaveState = "saved" | "dirty" | "saving" | "error";
const AUTOSAVE_MS = 1500;

export function ArticleEditor(props: ArticleEditorProps) {
  const t = useTranslations("editor");
  const tc = useTranslations("common");
  const format = useFormatter();
  const router = useRouter();

  const [meta, setMeta] = useState<Meta>({
    title: props.draft.title,
    summary: props.draft.summary,
    categoryId: props.categoryId,
    tagIds: props.tagIds,
    references: props.draft.references,
    disclosure: props.draft.disclosure,
    rightsConfirmed: props.draft.rightsConfirmed,
    consentConfirmed: props.draft.consentConfirmed,
  });
  const [content, setContent] = useState<DocNode>(props.draft.content);
  const [media, setMedia] = useState<ReadonlyMap<string, MediaItem>>(
    () => new Map(props.media.map((m) => [m.id, m])),
  );
  const [dialog, setDialog] = useState<DialogRequest | null>(null);
  const [confirm, setConfirm] = useState<"submit" | "delete" | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<Date | null>(null);

  // Autosave bookkeeping lives in refs so a save in flight never races a newer one.
  const latest = useRef({ meta, content });
  useEffect(() => {
    latest.current = { meta, content };
  }, [meta, content]);
  const expected = useRef(props.draft.updatedAt);
  const version = useRef(0);
  const savedVersion = useRef(0);
  const inFlight = useRef<Promise<boolean> | null>(null);
  const halted = useRef(false);
  const [isHalted, setIsHalted] = useState(false);

  const save = useCallback(async (): Promise<boolean> => {
    if (inFlight.current) {
      await inFlight.current;
      if (savedVersion.current === version.current) return true;
    }
    if (halted.current) return false;
    const v = version.current;
    const snapshot = latest.current;
    setSaveState("saving");
    const run = (async () => {
      const res = await saveDraftAction({
        articleId: props.articleId,
        expectedUpdatedAt: expected.current,
        ...snapshot.meta,
        content: snapshot.content,
      });
      if (res.ok) {
        expected.current = res.updatedAt;
        savedVersion.current = v;
        setSavedAt(new Date(res.updatedAt));
        setSaveError(null);
        setSaveState(version.current === v ? "saved" : "dirty");
        return true;
      }
      if (res.error === "conflict" || res.error === "locked" || res.error === "forbidden") {
        halted.current = true;
        setIsHalted(true);
      }
      setSaveError(t(`save.${res.error}`));
      setSaveState("error");
      return false;
    })();
    inFlight.current = run;
    try {
      return await run;
    } finally {
      inFlight.current = null;
    }
  }, [props.articleId, t]);

  const touch = useCallback(() => {
    version.current += 1;
    setSaveState((s) => (s === "error" && halted.current ? s : "dirty"));
  }, []);

  // Debounced autosave after the last change.
  useEffect(() => {
    if (saveState !== "dirty") return;
    const id = setTimeout(() => void save(), AUTOSAVE_MS);
    return () => clearTimeout(id);
  }, [saveState, meta, content, save]);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (version.current !== savedVersion.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, []);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3, 4] },
        code: false,
        codeBlock: false,
        strike: false,
        link: {
          openOnClick: false,
          autolink: true,
          defaultProtocol: "https",
          isAllowedUri: (url) => isAllowedHref(url),
          HTMLAttributes: { rel: "noopener noreferrer", target: null },
        },
      }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      Placeholder.configure({ placeholder: t("placeholder") }),
      Callout,
      Citation,
      ImageNode,
      GalleryNode,
      VideoNode,
      EmbedNode,
    ],
    content: props.draft.content,
    editorProps: {
      attributes: {
        class: "prose prose-lg max-w-none min-h-96 px-4 py-6 sm:px-8 focus:outline-none",
        "aria-label": t("contentLabel"),
        "aria-multiline": "true",
        role: "textbox",
      },
    },
    onUpdate: ({ editor: e }) => {
      setContent(cleanEditorJson(e.getJSON()) as DocNode);
      touch();
    },
  });

  const update = <K extends keyof Meta>(key: K, value: Meta[K]) => {
    setMeta((m) => ({ ...m, [key]: value }));
    touch();
  };

  const env = useMemo<EditorEnv>(
    () => ({
      media,
      rememberMedia: (item) => setMedia((prev) => new Map(prev).set(item.id, item)),
      openDialog: setDialog,
      references: meta.references,
    }),
    [media, meta.references],
  );

  const cited = useMemo(() => {
    const counts = new Map<string, number>();
    const walk = (nodes: unknown[] | undefined) =>
      nodes?.forEach((n) => {
        const node = n as { type?: string; attrs?: { refKey?: string }; content?: unknown[] };
        if (node.type === "citation" && node.attrs?.refKey)
          counts.set(node.attrs.refKey, (counts.get(node.attrs.refKey) ?? 0) + 1);
        walk(node.content);
      });
    walk(content.content);
    return counts;
  }, [content]);

  const checklist = useMemo(
    () =>
      submissionChecklist({
        ...meta,
        content,
        referenceKeys: meta.references.map((r) => r.key),
      }),
    [meta, content],
  );
  const words = useMemo(() => wordCount(docToPlainText(content)), [content]);

  async function submit() {
    setConfirm(null);
    if (!(await save())) return;
    const res = await submitArticleAction(props.articleId);
    if (res.ok) {
      toast.success(t("submitted"));
      router.refresh();
    } else {
      toast.error(res.error === "checklist" ? t("submitBlocked") : t("save.server"));
    }
  }

  const statusText =
    saveState === "saving"
      ? t("save.saving")
      : saveState === "dirty"
        ? t("save.unsaved")
        : saveState === "error"
          ? (saveError ?? t("save.error"))
          : savedAt
            ? t("save.saved", {
                time: format.dateTime(savedAt, { hour: "2-digit", minute: "2-digit" }),
              })
            : "";

  const blocked = blocksSubmission(checklist);
  // Checklist codes come from submissionChecklist(); each has a message under editor.checklist.items.
  const checklistText = (code: string, count: number) =>
    (t as unknown as (key: string, values: { count: number }) => string)(
      `checklist.items.${code}`,
      { count },
    );

  return (
    <EditorEnvContext.Provider value={env}>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-6">
          <div>
            <Label htmlFor="title">{t("title")}</Label>
            <Input
              id="title"
              className="text-2xl font-bold"
              maxLength={ARTICLE_LIMITS.title}
              value={meta.title}
              onChange={(e) => update("title", e.target.value)}
              aria-describedby="title-hint"
            />
            <p id="title-hint" className="mt-1.5 text-sm text-muted-foreground">
              {t("titleHint")}
            </p>
          </div>
          <div>
            <Label htmlFor="summary">{t("summary")}</Label>
            <Textarea
              id="summary"
              className="min-h-24"
              maxLength={ARTICLE_LIMITS.summary}
              value={meta.summary}
              onChange={(e) => update("summary", e.target.value)}
              aria-describedby="summary-hint"
            />
            <p id="summary-hint" className="mt-1.5 text-sm text-muted-foreground">
              {t("summaryHint")} ({meta.summary.length}/{ARTICLE_LIMITS.summary})
            </p>
          </div>

          <div>
            <p id="content-label" className="mb-1.5 text-sm font-semibold">
              {t("content")}{" "}
              <span className="font-normal text-muted-foreground">
                · {t("words", { count: words })}
              </span>
            </p>
            <div className="article-editor rounded-xl border border-input bg-surface focus-within:border-ring">
              {editor && <Toolbar editor={editor} open={setDialog} />}
              <EditorContent editor={editor} />
            </div>
          </div>

          <ReferencesPanel
            references={meta.references}
            citedCounts={cited}
            onChange={(refs) => update("references", refs)}
          />
        </div>

        <aside className="space-y-6 lg:sticky lg:top-4 lg:self-start" aria-label={t("settings")}>
          <section
            aria-label={t("actions")}
            className="space-y-3 rounded-xl border border-border p-4"
          >
            <p
              role="status"
              aria-live="polite"
              className={
                saveState === "error"
                  ? "text-sm font-medium text-danger-foreground"
                  : "text-sm text-muted-foreground"
              }
            >
              {statusText}
            </p>
            {saveState === "error" && !isHalted && (
              <Button type="button" size="sm" variant="outline" onClick={() => void save()}>
                {t("save.retry")}
              </Button>
            )}
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline">
                <Link
                  href={dynamicRoute(`/dashboard/artikler/${props.articleId}/forhandsvis`)}
                  target="_blank"
                  onClick={() => void save()}
                >
                  {t("preview")}
                </Link>
              </Button>
              {props.canSubmit ? (
                <Button type="button" disabled={blocked} onClick={() => setConfirm("submit")}>
                  {t("submit")}
                </Button>
              ) : null}
            </div>
            {!props.canSubmit && (
              <p className="text-sm text-muted-foreground">{t("submitPending")}</p>
            )}
            {props.canDelete && (
              <Button
                type="button"
                variant="link"
                className="text-danger-foreground"
                onClick={() => setConfirm("delete")}
              >
                {t("delete")}
              </Button>
            )}
          </section>

          <section
            aria-labelledby="checklist-title"
            className="rounded-xl border border-border p-4"
          >
            <h2 id="checklist-title" className="mb-3 text-base font-bold">
              {t("checklist.title")}
            </h2>
            {checklist.length === 0 ? (
              <p className="flex gap-2 text-sm">
                <CheckCircle2 aria-hidden className="size-5 shrink-0 text-tip-foreground" />
                {t("checklist.ok")}
              </p>
            ) : (
              <ul className="space-y-2 text-sm">
                {checklist.map((item) => (
                  <li key={item.code} className="flex gap-2">
                    {item.level === "error" ? (
                      <XCircle aria-hidden className="size-5 shrink-0 text-danger-foreground" />
                    ) : (
                      <AlertTriangle
                        aria-hidden
                        className="size-5 shrink-0 text-warning-foreground"
                      />
                    )}
                    <span>
                      <span className="sr-only">{t(`checklist.${item.level}`)}: </span>
                      {checklistText(item.code, item.count ?? 0)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="space-y-4 rounded-xl border border-border p-4">
            <div>
              <Label htmlFor="category">{t("category")}</Label>
              <Select
                id="category"
                value={meta.categoryId ?? ""}
                onChange={(e) => update("categoryId", e.target.value || null)}
              >
                <option value="">{t("chooseCategory")}</option>
                {props.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <fieldset>
              <legend className="mb-1.5 text-sm font-semibold">{t("tags")}</legend>
              <p className="mb-2 text-sm text-muted-foreground">{t("tagsHint")}</p>
              <ul className="max-h-56 space-y-1 overflow-y-auto">
                {props.tags.map((tag) => {
                  const checked = meta.tagIds.includes(tag.id);
                  return (
                    <li key={tag.id}>
                      <label className="flex min-h-9 items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          className="size-5"
                          checked={checked}
                          disabled={!checked && meta.tagIds.length >= ARTICLE_LIMITS.tags}
                          onChange={() =>
                            update(
                              "tagIds",
                              checked
                                ? meta.tagIds.filter((id) => id !== tag.id)
                                : [...meta.tagIds, tag.id],
                            )
                          }
                        />
                        {tag.name}
                      </label>
                    </li>
                  );
                })}
              </ul>
            </fieldset>
            <div>
              <Label htmlFor="disclosure">{t("disclosure")}</Label>
              <Textarea
                id="disclosure"
                className="min-h-24"
                maxLength={ARTICLE_LIMITS.disclosure}
                value={meta.disclosure}
                onChange={(e) => update("disclosure", e.target.value)}
                aria-describedby="disclosure-hint"
              />
              <p id="disclosure-hint" className="mt-1.5 text-sm text-muted-foreground">
                {t("disclosureHint")}
              </p>
            </div>
            <fieldset className="space-y-3">
              <legend className="mb-1.5 text-sm font-semibold">{t("declarations")}</legend>
              <label className="flex gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-0.5 size-5 shrink-0"
                  checked={meta.rightsConfirmed}
                  onChange={(e) => update("rightsConfirmed", e.target.checked)}
                />
                {t("rights")}
              </label>
              <label className="flex gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-0.5 size-5 shrink-0"
                  checked={meta.consentConfirmed}
                  onChange={(e) => update("consentConfirmed", e.target.checked)}
                />
                {t("consent")}
              </label>
            </fieldset>
          </section>
        </aside>
      </div>

      {editor && dialog?.kind === "image" && (
        <ImageDialog editor={editor} request={dialog} onClose={() => setDialog(null)} />
      )}
      {editor && dialog?.kind === "gallery" && (
        <GalleryDialog editor={editor} request={dialog} onClose={() => setDialog(null)} />
      )}
      {editor && dialog?.kind === "video" && (
        <VideoDialog editor={editor} request={dialog} onClose={() => setDialog(null)} />
      )}
      {editor && dialog?.kind === "embed" && (
        <EmbedDialog editor={editor} request={dialog} onClose={() => setDialog(null)} />
      )}
      {editor && dialog?.kind === "link" && (
        <LinkDialog editor={editor} onClose={() => setDialog(null)} />
      )}
      {editor && dialog?.kind === "citation" && (
        <CitationDialog editor={editor} onClose={() => setDialog(null)} />
      )}

      <Dialog
        open={confirm === "submit"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={t("submit")}
        description={t("submitConfirm")}
      >
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => setConfirm(null)}>
            {tc("cancel")}
          </Button>
          <Button type="button" onClick={() => void submit()}>
            {t("submit")}
          </Button>
        </div>
      </Dialog>
      <Dialog
        open={confirm === "delete"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={t("delete")}
        description={t("deleteConfirm")}
      >
        <form
          action={deleteArticleAction.bind(null, props.articleId)}
          className="flex justify-end gap-2"
        >
          <Button type="button" variant="ghost" onClick={() => setConfirm(null)}>
            {tc("cancel")}
          </Button>
          <Button type="submit" variant="danger">
            {t("delete")}
          </Button>
        </form>
      </Dialog>
    </EditorEnvContext.Provider>
  );
}
