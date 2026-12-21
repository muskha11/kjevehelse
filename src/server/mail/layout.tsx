import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  Section,
  Text,
} from "@react-email/components";

import { tEmail } from "./translator";

export type EmailContent = {
  subject: string;
  name?: string;
  paragraphs: string[];
  action?: { label: string; url: string };
  footnote?: string;
};

const colors = {
  text: "#16211f",
  muted: "#4a5754",
  primary: "#0f5e63",
  bg: "#fafaf7",
  border: "#d9ddd8",
};

/** Single, accessible email layout used by every transactional email (lang="nb"). */
export function EmailLayout({ subject, name, paragraphs, action, footnote }: EmailContent) {
  return (
    <Html lang="nb">
      <Head />
      <Preview>{subject}</Preview>
      <Body
        style={{
          backgroundColor: colors.bg,
          fontFamily: "Inter, Arial, sans-serif",
          color: colors.text,
        }}
      >
        <Container style={{ maxWidth: 560, margin: "0 auto", padding: "32px 24px" }}>
          <Text style={{ fontSize: 20, fontWeight: 700, color: colors.primary, margin: 0 }}>
            KjeveHelse
          </Text>
          <Heading as="h1" style={{ fontSize: 24, lineHeight: "32px", margin: "24px 0 16px" }}>
            {subject}
          </Heading>
          {name && (
            <Text style={{ fontSize: 16, lineHeight: "26px" }}>{tEmail("greeting", { name })}</Text>
          )}
          {paragraphs.map((p, i) => (
            <Text key={i} style={{ fontSize: 16, lineHeight: "26px", whiteSpace: "pre-line" }}>
              {p}
            </Text>
          ))}
          {action && (
            <Section style={{ margin: "28px 0" }}>
              <Button
                href={action.url}
                style={{
                  backgroundColor: colors.primary,
                  color: "#ffffff",
                  borderRadius: 8,
                  padding: "14px 22px",
                  fontWeight: 600,
                  fontSize: 16,
                }}
              >
                {action.label}
              </Button>
              <Text style={{ fontSize: 13, color: colors.muted, wordBreak: "break-all" }}>
                {action.url}
              </Text>
            </Section>
          )}
          {footnote && <Text style={{ fontSize: 14, color: colors.muted }}>{footnote}</Text>}
          <Text style={{ fontSize: 16, lineHeight: "26px", whiteSpace: "pre-line" }}>
            {tEmail("signoff")}
          </Text>
          <Hr style={{ borderColor: colors.border, margin: "32px 0 16px" }} />
          <Text style={{ fontSize: 12, color: colors.muted }}>{tEmail("footer")}</Text>
        </Container>
      </Body>
    </Html>
  );
}
