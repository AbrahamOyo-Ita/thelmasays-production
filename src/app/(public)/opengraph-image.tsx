import { cmsOg } from "@/lib/og";

export const alt = "ThelmaSays: When Thelma says it, it gets done.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export const revalidate = 3600;

export default function Image() {
  return cmsOg("home", { eyebrow: "Thelma Benson", title: "When Thelma says it, it gets", em: "done." });
}
