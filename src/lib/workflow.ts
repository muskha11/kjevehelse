import type { ArticleStatus } from "@/generated/prisma/enums";

/**
 * Editorial state machine for articles (docs/DECISIONS.md D22). Pure: the server layer decides
 * *who* may act (policy) and performs side effects; this module only decides *what* is allowed.
 *
 * A published article keeps its live revision while a newer draft moves through the workflow,
 * so "published" is `publishedRevisionId != null && status != ARCHIVED`, not a single status.
 */

export const REVIEW_ACTIONS = [
  "startReview",
  "requestChanges",
  "approve",
  "publish",
  "schedule",
  "unschedule",
  "reject",
  "unpublish",
  "republish",
] as const;
export type ReviewAction = (typeof REVIEW_ACTIONS)[number];

export type WorkflowState = {
  status: ArticleStatus;
  /** A live revision exists. */
  hasPublished: boolean;
  /** A (locked) draft revision is waiting for a decision. */
  hasDraft: boolean;
  scheduled: boolean;
};

const IN_REVIEW: readonly ArticleStatus[] = ["SUBMITTED", "IN_REVIEW"];

/** Status after the action, or null when the action is not allowed in this state. */
export function nextStatus(state: WorkflowState, action: ReviewAction): ArticleStatus | null {
  const { status, hasPublished, hasDraft, scheduled } = state;
  switch (action) {
    case "startReview":
      return status === "SUBMITTED" && hasDraft ? "IN_REVIEW" : null;
    case "requestChanges":
      return (IN_REVIEW.includes(status) || (status === "APPROVED" && !scheduled)) && hasDraft
        ? "CHANGES_REQUESTED"
        : null;
    case "approve":
      return IN_REVIEW.includes(status) && hasDraft ? "APPROVED" : null;
    case "publish":
    case "schedule":
      return status === "APPROVED" && hasDraft
        ? action === "publish"
          ? "PUBLISHED"
          : "APPROVED"
        : null;
    case "unschedule":
      return status === "APPROVED" && scheduled ? "APPROVED" : null;
    case "reject":
      // Rejecting a new revision of a live article returns it to its published state.
      if (!(IN_REVIEW.includes(status) || status === "APPROVED") || !hasDraft) return null;
      return hasPublished ? "PUBLISHED" : "REJECTED";
    case "unpublish":
      return hasPublished && status !== "ARCHIVED" ? "ARCHIVED" : null;
    case "republish":
      return hasPublished && status === "ARCHIVED" ? "PUBLISHED" : null;
  }
}

export function availableActions(state: WorkflowState): ReviewAction[] {
  return REVIEW_ACTIONS.filter((a) => nextStatus(state, a) !== null);
}

/** Actions that must carry a message to the author. */
export const ACTIONS_NEEDING_MESSAGE: readonly ReviewAction[] = ["requestChanges", "reject"];
