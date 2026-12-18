import { brandOg } from "@/lib/og";

export const alt = "Work with Thelma Benson: speaking, compere, coaching and productions";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return brandOg({ eyebrow: "Work with Thelma", title: "Bring Thelma", em: "into the room." });
}
