import type { Route } from "next";

/**
 * Compile-time checked route literal for places where TypeScript cannot infer the typed-routes
 * generic (arrays/objects of links). `route("/om-oss")` is checked against `/[slug]`.
 */
export function route<T extends string>(href: Route<T>): Route {
  return href as Route;
}

/**
 * For hrefs built or read at runtime (database slugs, validated `?neste=` values, search hits).
 * Only call it with values that are already known to be same-site paths.
 */
export function dynamicRoute(href: string): Route {
  return href as Route;
}
