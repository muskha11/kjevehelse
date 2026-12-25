type LlmsLink = { title: string; url: string; description?: string };
type LlmsDocument = {
  name: string;
  summary: string;
  notes: string[];
  sections: { title: string; links: LlmsLink[] }[];
};

/** Editors can type line breaks and brackets; neither may break the Markdown structure. */
const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();
const linkText = (s: string) => oneLine(s).replace(/[\\[\]]/g, "\\$&");

/** Renders the llms.txt format: title, summary quote, notes, then sections of links. */
export function renderLlmsTxt({ name, summary, notes, sections }: LlmsDocument): string {
  const blocks = [`# ${oneLine(name)}`, `> ${oneLine(summary)}`, ...notes.map(oneLine)];
  for (const { title, links } of sections) {
    if (links.length === 0) continue;
    const items = links.map(({ title: text, url, description }) => {
      const suffix = description?.trim() ? `: ${oneLine(description)}` : "";
      return `- [${linkText(text)}](${url})${suffix}`;
    });
    blocks.push(`## ${oneLine(title)}`, items.join("\n"));
  }
  return `${blocks.join("\n\n")}\n`;
}
