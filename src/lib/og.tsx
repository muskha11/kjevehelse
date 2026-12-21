import { ImageResponse } from "next/og";

export const OG_SIZE = { width: 1200, height: 630 } as const;

/** Shared Open Graph card: brand colours, eyebrow, title. No remote fonts or images. */
export function ogImage({
  eyebrow,
  title,
  siteName,
}: {
  eyebrow?: string;
  title: string;
  siteName: string;
}) {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 72,
        background: "linear-gradient(135deg, #0f5e63 0%, #17807b 100%)",
        color: "#ffffff",
      }}
    >
      <div style={{ display: "flex", fontSize: 32, fontWeight: 700, letterSpacing: 1 }}>
        {siteName}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        {eyebrow && (
          <div style={{ display: "flex", fontSize: 28, textTransform: "uppercase", opacity: 0.85 }}>
            {eyebrow}
          </div>
        )}
        <div
          style={{
            display: "flex",
            fontSize: title.length > 60 ? 56 : 68,
            fontWeight: 700,
            lineHeight: 1.15,
          }}
        >
          {title.length > 110 ? `${title.slice(0, 107)}…` : title}
        </div>
      </div>
      <div
        style={{ display: "flex", width: 120, height: 8, borderRadius: 4, background: "#f2c46d" }}
      />
    </div>,
    OG_SIZE,
  );
}
