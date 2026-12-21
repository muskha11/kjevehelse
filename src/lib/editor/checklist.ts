import { citationOrder, docToPlainText, hasNodeType, imagesMissingAlt, wordCount } from "./analyze";
import type { DocNode } from "./schema";

/**
 * What must be in place before an article can be sent for review. Errors block submission;
 * warnings are shown but do not block. Codes map to `editor.checklist.<code>` messages.
 */
export type ChecklistItem = { code: string; level: "error" | "warning"; count?: number };

export const MIN_WORDS = 150;

export function submissionChecklist(draft: {
  title: string;
  summary: string;
  categoryId: string | null;
  content: DocNode;
  referenceKeys: string[];
  disclosure: string;
  rightsConfirmed: boolean;
  consentConfirmed: boolean;
}): ChecklistItem[] {
  const items: ChecklistItem[] = [];
  const err = (code: string, count?: number) => items.push({ code, level: "error", count });
  const warn = (code: string, count?: number) => items.push({ code, level: "warning", count });

  if (draft.title.trim().length < 10) err("title");
  if (draft.summary.trim().length < 50) err("summary");
  if (!draft.categoryId) err("category");
  const words = wordCount(docToPlainText(draft.content));
  if (words < MIN_WORDS) err("length", MIN_WORDS);

  const missingAlt = imagesMissingAlt(draft.content);
  if (missingAlt > 0) err("alt", missingAlt);

  const cited = citationOrder(draft.content);
  const keys = new Set(draft.referenceKeys);
  const dangling = cited.filter((k) => !keys.has(k)).length;
  if (dangling > 0) err("danglingCitation", dangling);
  if (draft.referenceKeys.length === 0) warn("noReferences");
  const unused = draft.referenceKeys.filter((k) => !cited.includes(k)).length;
  if (unused > 0) warn("unusedReferences", unused);

  if (!draft.rightsConfirmed) err("rights");
  const hasMedia = ["image", "gallery", "video"].some((t) => hasNodeType(draft.content, t));
  if (hasMedia && !draft.consentConfirmed) err("consent");
  if (!draft.disclosure.trim()) warn("disclosure");
  return items;
}

export const blocksSubmission = (items: ChecklistItem[]) => items.some((i) => i.level === "error");
