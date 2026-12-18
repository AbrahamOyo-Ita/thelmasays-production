import type { Metadata, Viewport } from "next";
import { Fraunces, Manrope } from "next/font/google";
import { site } from "@/lib/site";
import "./globals.css";

const fraunces = Fraunces({
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz", "SOFT"],
  display: "swap",
  variable: "--font-fraunces",
  preload: true,
});

const manrope = Manrope({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-manrope",
  preload: true,
});

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: "Thelma Benson | ThelmaSays", template: "%s | ThelmaSays" },
  description:
    "Thelma Benson: entrepreneur, speaker and host. Book her for your stage, hire her teams, or join HerHaven. Based in Calabar, Nigeria.",
  applicationName: "ThelmaSays",
  authors: [{ name: site.person }],
  formatDetection: { telephone: false, email: false, address: false },
  openGraph: { type: "website", locale: "en_NG", siteName: "ThelmaSays" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
};

// Runs before first paint: marks JS-capable browsers (so reveal start states apply)
// and skips the intro curtain for the rest of the session once it has played (D-009).
const prePaint = `(function(d){d.classList.add('js');try{if(sessionStorage.getItem('ts-intro'))d.classList.add('intro-seen')}catch(e){}})(document.documentElement)`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-NG" className={`${fraunces.variable} ${manrope.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: prePaint }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
