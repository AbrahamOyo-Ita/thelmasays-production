import { ImageResponse } from "next/og";

const specs: Record<string, { size: number; pad: number; radius: number; mono?: boolean }> = {
  "icon-192.png": { size: 192, pad: 0, radius: 40 },
  "icon-512.png": { size: 512, pad: 0, radius: 110 },
  "maskable-512.png": { size: 512, pad: 0, radius: 0 },
  "badge-96.png": { size: 96, pad: 0, radius: 0, mono: true },
};

export const dynamic = "force-static";
export function generateStaticParams() {
  return Object.keys(specs).map((name) => ({ name }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const s = specs[name];
  if (!s) return new Response("Not found", { status: 404 });
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: s.mono ? "transparent" : "#3F0B1C",
        borderRadius: s.radius,
        color: s.mono ? "#FFFFFF" : "#FBE3EB",
        fontSize: s.size * (name.startsWith("maskable") ? 0.42 : 0.56),
        fontStyle: "italic",
        fontFamily: "serif",
      }}
    >
      T
    </div>,
    { width: s.size, height: s.size },
  );
}
