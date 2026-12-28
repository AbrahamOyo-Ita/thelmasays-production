import { Header } from "@/components/public/header";
import { Footer } from "@/components/public/footer";
import { AnnouncementBar } from "@/components/public/announcement-bar";
import { JsonLd } from "@/components/public/json-ld";
import { SmoothScroll } from "@/components/motion/smooth-scroll";
import { RevealObserver } from "@/components/motion/reveal-observer";
import { Cursor } from "@/components/motion/cursor";
import { PageWipe } from "@/components/motion/page-wipe";
import { ld } from "@/lib/seo";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <JsonLd data={[ld.organization(), ld.website()]} />
      <div className="site-canvas">
        <Header />
        <main id="main" tabIndex={-1} className="outline-none">
          {children}
        </main>
        <Footer />
      </div>
      <div aria-hidden="true" className="site-frame" />
      <AnnouncementBar />
      <RevealObserver />
      <SmoothScroll />
      <Cursor />
      <PageWipe />
    </>
  );
}
