"use client";

/**
 * Last-resort error page when the root layout itself fails. Providers are unavailable here,
 * so the Norwegian text is inlined; it mirrors messages/nb.json → errors.serverTitle/serverBody.
 */
export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="nb">
      <body
        style={{
          fontFamily: "system-ui, sans-serif",
          margin: 0,
          padding: "4rem 1rem",
          textAlign: "center",
        }}
      >
        <h1>Noe gikk galt</h1>
        <p>Det oppstod en feil hos oss. Prøv igjen om litt.</p>
        <button
          type="button"
          onClick={reset}
          style={{ minHeight: 44, padding: "0 1.25rem", marginTop: 16 }}
        >
          Prøv igjen
        </button>
      </body>
    </html>
  );
}
