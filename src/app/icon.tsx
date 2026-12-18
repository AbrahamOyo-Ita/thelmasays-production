import { ImageResponse } from "next/og";

export const size = { width: 64, height: 64 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#6D1A33", borderRadius: 14, color: "#FBE3EB", fontSize: 40, fontStyle: "italic", fontFamily: "serif" }}>
      T
    </div>,
    size,
  );
}
