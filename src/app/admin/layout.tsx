import type { Metadata, Viewport } from "next";
import { AdminShell } from "@/components/admin/shell";
import { SwRegister } from "@/components/admin/sw-register";
import { MotionProvider } from "@/components/motion/motion-provider";

export const metadata: Metadata = {
  title: { default: "Today", template: "%s | ThelmaSays Business" },
  description: "ThelmaSays Business admin.",
  manifest: "/admin/manifest.webmanifest",
  robots: { index: false, follow: false, nocache: true },
  appleWebApp: { capable: true, title: "ThelmaSays", statusBarStyle: "default" },
  icons: { apple: "/admin/icons/icon-192.png" },
};

export const viewport: Viewport = { themeColor: "#FFFFFF", viewportFit: "cover" };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <MotionProvider>
      <AdminShell>{children}</AdminShell>
      <SwRegister />
    </MotionProvider>
  );
}
