const MAILPIT = process.env.MAILPIT_URL ?? "http://localhost:8025";

type Summary = { ID: string; Subject: string };

/** Polls Mailpit until a message to `to` whose subject contains `subject` arrives; returns its HTML body. */
export async function waitForEmail(
  to: string,
  subject: string,
  timeoutMs = 15_000,
): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`);
    const { messages } = (await res.json()) as { messages: Summary[] };
    const match = messages.find((m) => m.Subject.includes(subject));
    if (match) {
      const msg = (await (await fetch(`${MAILPIT}/api/v1/message/${match.ID}`)).json()) as {
        HTML: string;
      };
      return msg.HTML;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`No email to ${to} with subject containing "${subject}"`);
}

export function firstLink(html: string, pathFragment: string): string {
  const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!.replaceAll("&amp;", "&"));
  const url = hrefs.find((u) => u.includes(pathFragment));
  if (!url) throw new Error(`No link containing ${pathFragment} in email`);
  return url;
}
