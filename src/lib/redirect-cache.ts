import { normalisePath } from "./redirects";

/**
 * In-memory redirect map for the proxy. Proxy must stay fast, so it never waits on the
 * database: the map is fetched from /api/internal/redirects and refreshed in the background.
 * Changes made in the admin take effect within REFRESH_MS. A failed fetch keeps the old map.
 */
type Entry = { toPath: string; permanent: boolean };

const REFRESH_MS = 60_000;
const RETRY_MS = 10_000;

let map = new Map<string, Entry>();
let fetchedAt = 0;
let loading: Promise<void> | null = null;

function baseUrl(): string {
  return (process.env.INTERNAL_APP_URL || process.env.APP_URL || "http://localhost:3000").replace(
    /\/$/,
    "",
  );
}

function authHeader(): Record<string, string> {
  return { authorization: `Bearer ${process.env.INTERNAL_API_SECRET ?? ""}` };
}

async function refresh(): Promise<void> {
  try {
    const res = await fetch(`${baseUrl()}/api/internal/redirects`, {
      headers: authHeader(),
      signal: AbortSignal.timeout(2000),
    });
    if (!res.ok) throw new Error(`status ${res.status}`);
    const body = (await res.json()) as { redirects: ({ fromPath: string } & Entry)[] };
    map = new Map(
      body.redirects.map((r) => [r.fromPath, { toPath: r.toPath, permanent: r.permanent }]),
    );
    fetchedAt = Date.now();
  } catch {
    // Try again soon; keep serving the previous map.
    fetchedAt = Date.now() - REFRESH_MS + RETRY_MS;
  } finally {
    loading = null;
  }
}

function safeDecode(path: string): string {
  try {
    return decodeURIComponent(path);
  } catch {
    return path; // Malformed escapes: look up the raw path rather than failing the request.
  }
}

export async function findRedirect(
  pathname: string,
): Promise<(Entry & { fromPath: string }) | null> {
  const stale = Date.now() - fetchedAt > REFRESH_MS;
  if (stale && !loading) loading = refresh();
  // Only the very first lookup waits; later refreshes happen in the background.
  if (fetchedAt === 0 && loading) await loading;
  const fromPath = normalisePath(safeDecode(pathname));
  const hit = map.get(fromPath);
  return hit ? { fromPath, ...hit } : null;
}

export function countHit(fromPath: string): Promise<void> {
  return fetch(`${baseUrl()}/api/internal/redirects`, {
    method: "POST",
    headers: { ...authHeader(), "content-type": "application/json" },
    body: JSON.stringify({ fromPath }),
    signal: AbortSignal.timeout(2000),
  }).then(
    () => undefined,
    () => undefined,
  );
}
