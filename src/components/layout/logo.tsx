import Link from "next/link";

/** Wordmark with a simple jaw-arc mark. The SVG is decorative; the link text names the site. */
export function Logo({ name }: { name: string }) {
  return (
    <Link
      href="/"
      className="inline-flex min-h-11 items-center gap-2.5 rounded-md text-lg font-bold tracking-tight text-foreground no-underline"
    >
      <svg aria-hidden="true" viewBox="0 0 32 32" className="size-8 shrink-0">
        <rect width="32" height="32" rx="9" className="fill-primary" />
        <path
          d="M9 12c0 6 3.2 10 7 10s7-4 7-10"
          fill="none"
          strokeWidth="2.6"
          strokeLinecap="round"
          className="stroke-primary-foreground"
        />
        <circle cx="9" cy="10.5" r="2" className="fill-primary-foreground" />
        <circle cx="23" cy="10.5" r="2" className="fill-primary-foreground" />
      </svg>
      <span>{name}</span>
    </Link>
  );
}
