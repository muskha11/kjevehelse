/**
 * Structured data. JSON is escaped so a "</script>" inside content can never close the tag.
 * `application/ld+json` is not executed, so CSP does not need a nonce for it.
 *
 * Always one object with a top-level "@context"; use "@graph" for several items. A top-level array
 * is valid JSON-LD, but scripts that some browsers inject read `data["@context"]` and throw on it.
 */
type JsonLdDocument = { "@context": "https://schema.org" } & Record<string, unknown>;

export function JsonLd({ data }: { data: JsonLdDocument }) {
  const json = JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}
