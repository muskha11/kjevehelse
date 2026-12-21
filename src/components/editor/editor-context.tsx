"use client";

import { createContext, useContext } from "react";

import type { ReferenceInput } from "@/lib/validation/reference";
import type { MediaItem } from "@/server/queries/media";

export type DialogRequest =
  | { kind: "image"; pos?: number; attrs?: Record<string, unknown> }
  | { kind: "gallery"; pos?: number; attrs?: Record<string, unknown> }
  | { kind: "video"; pos?: number; attrs?: Record<string, unknown> }
  | { kind: "embed"; pos?: number; attrs?: Record<string, unknown> }
  | { kind: "link" }
  | { kind: "citation" };

export type EditorEnv = {
  media: ReadonlyMap<string, MediaItem>;
  rememberMedia: (item: MediaItem) => void;
  openDialog: (request: DialogRequest) => void;
  references: ReferenceInput[];
};

export const EditorEnvContext = createContext<EditorEnv | null>(null);

export function useEditorEnv(): EditorEnv {
  const env = useContext(EditorEnvContext);
  if (!env) throw new Error("useEditorEnv outside a rich-text editor");
  return env;
}
