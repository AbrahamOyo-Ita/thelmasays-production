import type { Metadata } from "next";

// D-078: private to each visitor. Never indexed, never passed on as a referrer.
export const metadata: Metadata = { title: "Your chat", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function ChatLayout({ children }: { children: React.ReactNode }) {
  return <main id="main" className="flex h-dvh flex-col bg-white">{children}</main>;
}
