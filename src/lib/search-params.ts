/** Helpers for reading untrusted query-string values in pages. */
export function param(value: string | string[] | undefined, max = 100): string {
  const v = Array.isArray(value) ? value[0] : value;
  return (v ?? "").trim().slice(0, max);
}

export function oneOf<T extends string>(
  value: string | string[] | undefined,
  options: readonly T[],
  fallback: T,
): T {
  const v = param(value);
  return (options as readonly string[]).includes(v) ? (v as T) : fallback;
}
