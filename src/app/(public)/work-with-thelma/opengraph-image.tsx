import { cmsOg } from "@/lib/og";

export const alt = "Work with Thelma Benson: speaking, compere, coaching and productions";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export const revalidate = 3600;

export default function Image() {
  return cmsOg("work-with-thelma", { eyebrow: "Work with Thelma", title: "Bring Thelma", em: "into the room." });
}
