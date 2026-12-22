import { brandOg } from "@/lib/og";

export const alt = "About Thelma Benson";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return brandOg({ eyebrow: "About", title: "The woman behind", em: "the word." });
}
