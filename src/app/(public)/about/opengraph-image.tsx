import { cmsOg } from "@/lib/og";

export const alt = "About Thelma Benson";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export const revalidate = 3600;

export default function Image() {
  return cmsOg("about", { eyebrow: "About", title: "The woman behind", em: "the word." });
}
