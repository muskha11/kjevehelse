import "server-only";

import { type DocNode, docSchema, emptyDoc, parseDoc, shortDocSchema } from "@/lib/editor/schema";

import { log } from "../log";

/**
 * Stored documents were validated on write; they are validated again on read so a bad
 * row (manual DB edit, old schema) can never reach the renderer. Invalid → empty + log.
 */
export function readDoc(value: unknown, context: string, short = false): DocNode {
  try {
    return parseDoc(value, short ? shortDocSchema : docSchema);
  } catch (err) {
    log.error({ err, context }, "stored document failed validation");
    return emptyDoc;
  }
}
