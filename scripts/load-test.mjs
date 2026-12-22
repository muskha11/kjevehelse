#!/usr/bin/env node
/**
 * Load test for the public pages (docs/PLAN.md phase 6). Run against a production build:
 *   npm run build && npm run start   # then, in another terminal:
 *   node scripts/load-test.mjs http://localhost:3000
 * Each route gets 20 s at 50 connections. Fails (exit 1) on errors, non-2xx answers or a p99
 * latency above the budget, so it can gate a release.
 */
import autocannon from "autocannon";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const duration = Number(process.env.LOAD_DURATION ?? 20);
const connections = Number(process.env.LOAD_CONNECTIONS ?? 50);
const P99_BUDGET_MS = Number(process.env.LOAD_P99_MS ?? 1000);

const routes = [
  "/",
  "/artikler",
  "/kunnskap",
  "/sporsmal-og-svar",
  "/fagpersoner",
  "/sok?q=kjeve",
  "/api/health",
];

let failed = false;
console.log(
  `base ${base} · ${connections} connections · ${duration}s per route · p99 budget ${P99_BUDGET_MS} ms\n`,
);
console.log(
  "route".padEnd(24),
  "req/s".padStart(8),
  "p50 ms".padStart(8),
  "p99 ms".padStart(8),
  "non-2xx".padStart(8),
  "errors".padStart(7),
);
for (const path of routes) {
  const r = await autocannon({ url: base + path, connections, duration });
  const bad = r.non2xx + r.errors + r.timeouts;
  const over = r.latency.p99 > P99_BUDGET_MS;
  if (bad > 0 || over) failed = true;
  console.log(
    path.padEnd(24),
    r.requests.average.toFixed(0).padStart(8),
    String(r.latency.p50).padStart(8),
    String(r.latency.p99).padStart(8),
    String(r.non2xx).padStart(8),
    String(r.errors + r.timeouts).padStart(7),
    over ? " ← p99 over budget" : "",
  );
}
process.exit(failed ? 1 : 0);
