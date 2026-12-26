import type { AccountStatus, ArticleStatus, Role } from "@/generated/prisma/enums";

/**
 * Central authorization policy. Every Server Action, Route Handler and page calls
 * `authorize()`/`can()` from here; hiding UI is never the protection.
 *
 * Roles:
 *  - ADMIN: everything, including publishing directly without a separate review (D39). The only
 *    limits protect the site itself: no changing one's own role, no editing of the audit log.
 *  - EDITOR: moderation of content (articles, pages, FAQ, taxonomy, media, contact inbox).
 *    Cannot manage users, roles, professional approvals, settings, redirects or the audit log.
 *  - DENTIST: approved professional; own profile, own articles, own media.
 *  - PENDING_PROFESSIONAL: like DENTIST but cannot submit articles for review.
 */

export type Actor = {
  id: string;
  role: Role;
  status: AccountStatus;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  deletedAt?: Date | null;
};

export type ArticleResource = { authorId: string; status: ArticleStatus };
export type OwnedResource = { ownerId: string };

type ResourceFree =
  | "admin:access"
  | "article:create"
  | "article:review"
  | "article:publish"
  | "article:publishDirect"
  | "media:upload"
  | "media:manageAll"
  | "profile:approve"
  | "user:manage"
  | "user:delete"
  | "user:changeRole"
  | "user:impersonate"
  | "settings:manage"
  | "audit:read"
  | "redirects:manage"
  | "content:manage"
  | "contact:read";

export type Action =
  | { action: ResourceFree }
  | {
      action: "article:read" | "article:update" | "article:submit" | "article:delete";
      resource: ArticleResource;
    }
  | { action: "media:read" | "media:delete"; resource: OwnedResource }
  | { action: "profile:update"; resource: { userId: string } };

const STAFF: readonly Role[] = ["ADMIN", "EDITOR"];
const PROFESSIONAL: readonly Role[] = ["DENTIST", "PENDING_PROFESSIONAL"];

/** Article states in which the author may still edit the draft revision. */
export const AUTHOR_EDITABLE: readonly ArticleStatus[] = [
  "DRAFT",
  "CHANGES_REQUESTED",
  "PUBLISHED",
  "REJECTED",
];

function isActive(user: Actor): boolean {
  if (user.deletedAt) return false;
  if (!user.emailVerified) return false;
  return user.status === "APPROVED" || user.status === "PENDING";
}

export function can(user: Actor | null | undefined, request: Action): boolean {
  if (!user || !isActive(user)) return false;
  const isAdmin = user.role === "ADMIN";
  const isStaff = STAFF.includes(user.role);
  const isPro = PROFESSIONAL.includes(user.role);
  // Staff must use 2FA before any privileged action (brief §2).
  const staffReady = isStaff && user.status === "APPROVED" && user.twoFactorEnabled;

  switch (request.action) {
    case "admin:access":
    case "article:review":
    case "article:publish":
    case "content:manage":
    case "contact:read":
    case "media:manageAll":
      return staffReady;

    case "article:publishDirect":
    case "profile:approve":
    case "user:manage":
    case "user:delete":
    case "user:changeRole":
    case "user:impersonate":
    case "settings:manage":
    case "audit:read":
    case "redirects:manage":
      return isAdmin && staffReady;

    case "article:create":
    case "media:upload":
      return isPro || staffReady;

    case "article:read":
      return request.resource.authorId === user.id || staffReady;

    case "article:update": {
      if (staffReady) return true;
      return (
        request.resource.authorId === user.id && AUTHOR_EDITABLE.includes(request.resource.status)
      );
    }

    case "article:submit":
      if (!AUTHOR_EDITABLE.includes(request.resource.status)) return false;
      if (isAdmin && staffReady) return true;
      return (
        request.resource.authorId === user.id &&
        user.role === "DENTIST" &&
        user.status === "APPROVED"
      );

    case "article:delete":
      // Authors may delete drafts that were never published; staff may delete anything.
      if (staffReady) return true;
      return request.resource.authorId === user.id && request.resource.status === "DRAFT";

    case "media:read":
    case "media:delete":
      return request.resource.ownerId === user.id || staffReady;

    case "profile:update":
      return (isPro && request.resource.userId === user.id) || (isAdmin && staffReady);
  }
}

export class ForbiddenError extends Error {
  constructor(message = "Forbidden") {
    super(message);
    this.name = "ForbiddenError";
  }
}

/** Throws ForbiddenError unless the actor may perform the action. */
export function authorize(user: Actor | null | undefined, request: Action): asserts user is Actor {
  if (!can(user, request)) throw new ForbiddenError(`Not allowed: ${request.action}`);
}
