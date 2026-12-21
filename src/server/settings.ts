import "server-only";

import { unstable_cache } from "next/cache";

import { resolveSettings, type SettingsKey, type SettingsValue } from "@/lib/settings";

import { db } from "./db";

export const SETTINGS_TAG = "settings";

const load = unstable_cache(
  async (key: SettingsKey) => (await db.siteSetting.findUnique({ where: { key } }))?.value ?? null,
  ["site-setting"],
  { tags: [SETTINGS_TAG], revalidate: 3600 },
);

export async function getSettings<K extends SettingsKey>(key: K): Promise<SettingsValue<K>> {
  return resolveSettings(key, await load(key));
}
