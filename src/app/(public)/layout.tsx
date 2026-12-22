import { Header } from "@/components/public/header";
import { Footer } from "@/components/public/footer";
import { JsonLd } from "@/components/public/json-ld";
import { SmoothScroll } from "@/components/motion/smooth-scroll";
import { RevealObserver } from "@/components/motion/reveal-observer";
import { Cursor } from "@/components/motion/cursor";
import { PageWipe } from "@/components/motion/page-wipe";
import { Announcement } from "@/components/public/announcement";
import { loadSettings } from "@/domain/cms/public";
import { ld } from "@/lib/seo";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const { settings } = await loadSettings();
  return (
    <>
      <JsonLd data={[ld.organization(), ld.website()]} />
      <Announcement settings={settings} now={new Date()} />
      <Header />
      <main id="main" tabIndex={-1} className="outline-none">
        {children}
      </main>
      <Footer settings={settings} />
      <RevealObserver />
      <SmoothScroll />
      <Cursor />
      <PageWipe />
    </>
  );
}
