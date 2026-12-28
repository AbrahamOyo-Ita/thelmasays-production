import type { Metadata, Viewport } from "next";
import { Geist, Instrument_Serif } from "next/font/google";
import { observabilityBootstrap } from "@/lib/observability-bootstrap";
import { InlineScript } from "@/components/inline-script";
import { VercelInsights } from "@/components/vercel-insights";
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
// Then error capture and the site-wide analytics listeners, before React boots (D-075).
const prePaint =
  `(function(d){d.classList.add('js');setTimeout(function(){if(!d.hasAttribute('data-reveal-ready'))d.classList.remove('js')},4000)})(document.documentElement);` +
  `(${String(observabilityBootstrap)})(window,document);`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-NG" className={`${geist.variable} ${instrumentSerif.variable}`} suppressHydrationWarning>
      <head>
        {/* Runs from the server HTML. If React re-creates the root in the browser (a hot reload, a hydration mismatch), the copy it builds is inert. */}
        <InlineScript html={prePaint} />
        {/* PRD section 22: cookieless analytics and real-visitor speed, on Vercel deployments only. */}
        {process.env.VERCEL === "1" && <VercelInsights />}
      </head>
      <body>
        {children}
      </body>
    </html>
  );
}
