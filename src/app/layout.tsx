import type { Metadata, Viewport } from "next";
import { Geist, Instrument_Serif } from "next/font/google";
import { InlineScript } from "@/components/inline-script";
import { SiteAnalytics } from "@/components/analytics";
import { ErrorReporter } from "@/components/error-reporter";
import { site } from "@/lib/site";
import "./globals.css";

// Geist carries headlines, interface and body: one clean sans for the whole platform (D-062).
const geist = Geist({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-geist",
  preload: true,
});

// Instrument Serif italic is the accent voice only: the pink and burgundy words. Preloaded because the hero uses it.
const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  // Italic only: every serif use is an italic accent, so the upright face would be a wasted download before first paint.
  style: "italic",
  display: "swap",
  variable: "--font-instrument-serif",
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

// Runs before first paint: marks JS-capable browsers so reveal start states apply.
// Safety net: if RevealObserver has not started within 4 s (failed or very slow scripts), drop the class so content shows.
const prePaint = `(function(d){d.classList.add('js');setTimeout(function(){if(!d.hasAttribute('data-reveal-ready'))d.classList.remove('js')},4000)})(document.documentElement)`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-NG" className={`${geist.variable} ${instrumentSerif.variable}`} suppressHydrationWarning>
      <head>
        <InlineScript html={prePaint} />
      </head>
      <body>
        {children}
        {/* PRD section 22: cookieless analytics and real-visitor speed, on Vercel deployments only. */}
        <SiteAnalytics enabled={process.env.VERCEL === "1"} />
        <ErrorReporter />
      </body>
    </html>
  );
}
