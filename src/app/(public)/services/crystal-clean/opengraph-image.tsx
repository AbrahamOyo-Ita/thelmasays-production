import { cmsOg } from "@/lib/og";

export const alt = "Crystal Clean cleaning services in Calabar";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export const revalidate = 3600;

export default function Image() {
  return cmsOg("crystal-clean", { eyebrow: "Crystal Clean · Calabar", title: "Walk in.", em: "Breathe out." });
}
