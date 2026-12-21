import { describe, expect, it } from "vitest";

import { availableActions, nextStatus, type WorkflowState } from "./workflow";

const s = (p: Partial<WorkflowState>): WorkflowState => ({
  status: "DRAFT",
  hasPublished: false,
  hasDraft: true,
  scheduled: false,
  ...p,
});

describe("article workflow", () => {
  it("runs submit → review → approve → publish", () => {
    expect(nextStatus(s({ status: "SUBMITTED" }), "startReview")).toBe("IN_REVIEW");
    expect(nextStatus(s({ status: "IN_REVIEW" }), "approve")).toBe("APPROVED");
    expect(nextStatus(s({ status: "SUBMITTED" }), "approve")).toBe("APPROVED");
    expect(nextStatus(s({ status: "APPROVED" }), "publish")).toBe("PUBLISHED");
    expect(nextStatus(s({ status: "APPROVED" }), "schedule")).toBe("APPROVED");
  });

  it("never publishes without approval or a draft", () => {
    for (const status of [
      "DRAFT",
      "SUBMITTED",
      "IN_REVIEW",
      "CHANGES_REQUESTED",
      "REJECTED",
    ] as const) {
      expect(nextStatus(s({ status }), "publish")).toBeNull();
    }
    expect(nextStatus(s({ status: "APPROVED", hasDraft: false }), "publish")).toBeNull();
  });

  it("rejecting a revision of a live article keeps it published", () => {
    expect(nextStatus(s({ status: "IN_REVIEW" }), "reject")).toBe("REJECTED");
    expect(nextStatus(s({ status: "IN_REVIEW", hasPublished: true }), "reject")).toBe("PUBLISHED");
  });

  it("does not request changes on a scheduled article", () => {
    expect(nextStatus(s({ status: "APPROVED" }), "requestChanges")).toBe("CHANGES_REQUESTED");
    expect(nextStatus(s({ status: "APPROVED", scheduled: true }), "requestChanges")).toBeNull();
    expect(nextStatus(s({ status: "APPROVED", scheduled: true }), "unschedule")).toBe("APPROVED");
  });

  it("unpublishes from any live state and republishes archived ones", () => {
    const live = { hasPublished: true, hasDraft: false };
    expect(nextStatus(s({ status: "PUBLISHED", ...live }), "unpublish")).toBe("ARCHIVED");
    expect(nextStatus(s({ status: "SUBMITTED", hasPublished: true }), "unpublish")).toBe(
      "ARCHIVED",
    );
    expect(nextStatus(s({ status: "ARCHIVED", ...live }), "republish")).toBe("PUBLISHED");
    expect(nextStatus(s({ status: "DRAFT" }), "unpublish")).toBeNull();
    expect(nextStatus(s({ status: "ARCHIVED", hasPublished: false }), "republish")).toBeNull();
  });

  it("offers no review actions on an author's draft", () => {
    expect(availableActions(s({ status: "DRAFT" }))).toEqual([]);
    expect(availableActions(s({ status: "SUBMITTED" }))).toEqual([
      "startReview",
      "requestChanges",
      "approve",
      "reject",
    ]);
  });
});
