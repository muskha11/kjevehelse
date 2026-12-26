import { describe, expect, it } from "vitest";

import { type Actor, authorize, can, ForbiddenError } from "./policy";

const actor = (overrides: Partial<Actor> = {}): Actor => ({
  id: "u1",
  role: "DENTIST",
  status: "APPROVED",
  emailVerified: true,
  twoFactorEnabled: false,
  deletedAt: null,
  ...overrides,
});

const admin = actor({ id: "admin", role: "ADMIN", twoFactorEnabled: true });
const editor = actor({ id: "editor", role: "EDITOR", twoFactorEnabled: true });
const dentist = actor();
const pending = actor({ id: "p1", role: "PENDING_PROFESSIONAL", status: "PENDING" });

describe("policy", () => {
  it("denies anonymous visitors everything", () => {
    expect(can(null, { action: "article:create" })).toBe(false);
    expect(can(undefined, { action: "admin:access" })).toBe(false);
  });

  it("denies suspended, rejected, unverified and deleted users", () => {
    for (const u of [
      actor({ status: "SUSPENDED" }),
      actor({ status: "REJECTED" }),
      actor({ emailVerified: false }),
      actor({ deletedAt: new Date() }),
      actor({ role: "ADMIN", twoFactorEnabled: true, status: "SUSPENDED" }),
    ]) {
      expect(can(u, { action: "article:create" })).toBe(false);
      expect(can(u, { action: "admin:access" })).toBe(false);
    }
  });

  it("requires 2FA for staff privileges", () => {
    expect(can(actor({ role: "ADMIN", twoFactorEnabled: false }), { action: "admin:access" })).toBe(
      false,
    );
    expect(can(admin, { action: "admin:access" })).toBe(true);
  });

  it("limits editors to content moderation", () => {
    expect(can(editor, { action: "article:review" })).toBe(true);
    expect(can(editor, { action: "content:manage" })).toBe(true);
    expect(can(editor, { action: "user:manage" })).toBe(false);
    expect(can(editor, { action: "profile:approve" })).toBe(false);
    expect(can(editor, { action: "settings:manage" })).toBe(false);
    expect(can(editor, { action: "audit:read" })).toBe(false);
  });

  it("never gives professionals admin access", () => {
    expect(can(dentist, { action: "admin:access" })).toBe(false);
    expect(can(dentist, { action: "article:review" })).toBe(false);
  });

  it("lets authors read and edit only their own articles", () => {
    const own = { authorId: "u1", status: "DRAFT" as const };
    const other = { authorId: "someone-else", status: "DRAFT" as const };
    expect(can(dentist, { action: "article:read", resource: own })).toBe(true);
    expect(can(dentist, { action: "article:update", resource: own })).toBe(true);
    expect(can(dentist, { action: "article:read", resource: other })).toBe(false);
    expect(can(dentist, { action: "article:update", resource: other })).toBe(false);
    expect(can(admin, { action: "article:update", resource: other })).toBe(true);
  });

  it("locks articles while they are under review", () => {
    for (const status of ["SUBMITTED", "IN_REVIEW", "APPROVED", "ARCHIVED"] as const) {
      expect(can(dentist, { action: "article:update", resource: { authorId: "u1", status } })).toBe(
        false,
      );
    }
  });

  it("only approved dentists can submit for review", () => {
    const own = (id: string) => ({ authorId: id, status: "DRAFT" as const });
    expect(can(dentist, { action: "article:submit", resource: own("u1") })).toBe(true);
    expect(can(pending, { action: "article:submit", resource: own("p1") })).toBe(false);
    expect(can(pending, { action: "article:create" })).toBe(true);
  });

  it("lets administrators, and only them, submit and publish directly", () => {
    const own = { authorId: "admin", status: "DRAFT" as const };
    const other = { authorId: "u1", status: "CHANGES_REQUESTED" as const };
    expect(can(admin, { action: "article:submit", resource: own })).toBe(true);
    expect(can(admin, { action: "article:submit", resource: other })).toBe(true);
    expect(can(admin, { action: "article:publishDirect" })).toBe(true);
    // An unpublished article must not go live again just by being submitted.
    expect(
      can(admin, { action: "article:submit", resource: { authorId: "u1", status: "ARCHIVED" } }),
    ).toBe(false);
    for (const user of [editor, dentist, pending, { ...admin, twoFactorEnabled: false }]) {
      expect(can(user, { action: "article:publishDirect" })).toBe(false);
    }
    expect(can(editor, { action: "article:submit", resource: other })).toBe(false);
  });

  it("only allows authors to delete never-published drafts", () => {
    expect(
      can(dentist, { action: "article:delete", resource: { authorId: "u1", status: "DRAFT" } }),
    ).toBe(true);
    expect(
      can(dentist, { action: "article:delete", resource: { authorId: "u1", status: "PUBLISHED" } }),
    ).toBe(false);
  });

  it("scopes media and profiles to their owner", () => {
    expect(can(dentist, { action: "media:read", resource: { ownerId: "u1" } })).toBe(true);
    expect(can(dentist, { action: "media:delete", resource: { ownerId: "x" } })).toBe(false);
    expect(can(dentist, { action: "profile:update", resource: { userId: "u1" } })).toBe(true);
    expect(can(dentist, { action: "profile:update", resource: { userId: "x" } })).toBe(false);
    expect(can(editor, { action: "profile:update", resource: { userId: "x" } })).toBe(false);
    expect(can(admin, { action: "profile:update", resource: { userId: "x" } })).toBe(true);
  });

  it("authorize throws ForbiddenError", () => {
    expect(() => authorize(dentist, { action: "user:manage" })).toThrow(ForbiddenError);
    expect(() => authorize(admin, { action: "user:manage" })).not.toThrow();
  });
});
