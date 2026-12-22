import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

const font = (pkg: string, file: string) => readFile(join(process.cwd(), "node_modules/@fontsource", pkg, "files", file));

/** Brand OG card: burgundy-900, Fraunces headline with italic emphasis, Manrope eyebrow. */
export async function brandOg({ eyebrow, title, em }: { eyebrow: string; title: string; em?: string }) {
  const [fr, frI, mn] = await Promise.all([
    font("fraunces", "fraunces-latin-400-normal.woff"),
    font("fraunces", "fraunces-latin-300-italic.woff"),
    font("manrope", "manrope-latin-600-normal.woff"),
  ]);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#3F0B1C", padding: 72, position: "relative" }}>
        <div style={{ position: "absolute", right: -120, top: -80, width: 520, height: 520, borderRadius: 999, background: "#6D1A33", display: "flex" }} />
        <div style={{ position: "absolute", right: 120, bottom: -160, width: 300, height: 300, borderRadius: 999, background: "#F2A7C0", opacity: 0.9, display: "flex" }} />
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontFamily: "Manrope", fontSize: 22, letterSpacing: 4, textTransform: "uppercase", color: "#FBE3EB" }}>
          <div style={{ width: 40, height: 2, background: "#E05A8A", display: "flex" }} />
          {eyebrow}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", fontFamily: "Fraunces", fontSize: 92, lineHeight: 1, letterSpacing: -2, color: "#FFFFFF", maxWidth: 900 }}>
          <span>{title}</span>
          {em && <span style={{ fontFamily: "Fraunces Italic", color: "#F2A7C0", marginLeft: 20 }}>{em}</span>}
        </div>
        <div style={{ display: "flex", fontFamily: "Fraunces", fontSize: 40, color: "#FFFFFF" }}>
          Thelma<span style={{ fontFamily: "Fraunces Italic", color: "#F2A7C0" }}>Says</span>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: [
        { name: "Fraunces", data: fr, weight: 400, style: "normal" },
        { name: "Fraunces Italic", data: frI, weight: 300, style: "italic" },
        { name: "Manrope", data: mn, weight: 600, style: "normal" },
      ],
    },
  );
}
