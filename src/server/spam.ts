import "server-only";

import { unstable_cache } from "next/cache";

import { TAGS } from "./cache-tags";
import { db } from "./db";

const getBannedWords = unstable_cache(
  async () =>
    (await db.bannedWord.findMany({ select: { word: true } })).map((w) => w.word.toLowerCase()),
  ["banned-words"],
  { tags: [TAGS.settings], revalidate: 3600 },
);

const MAX_LINKS = 3;

/** Cheap heuristics for public free-text input; true means "treat as spam". */
export async function looksLikeSpam(text: string): Promise<boolean> {
  const lower = text.toLowerCase();
  const links = lower.match(/https?:\/\//g)?.length ?? 0;
  if (links > MAX_LINKS) return true;
  const words = await getBannedWords();
  return words.some((w) => w && lower.includes(w));
}
