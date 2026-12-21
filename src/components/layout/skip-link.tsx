export function SkipLink({ label }: { label: string }) {
  return (
    <a
      href="#hovedinnhold"
      className="sr-only z-100 rounded-md bg-primary px-4 py-3 font-semibold text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
    >
      {label}
    </a>
  );
}
