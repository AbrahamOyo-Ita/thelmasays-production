import { Header } from "@/components/public/header";
import { Footer } from "@/components/public/footer";
import { JsonLd } from "@/components/public/json-ld";
import { MotionProvider } from "@/components/motion/motion-provider";
import { SmoothScroll } from "@/components/motion/smooth-scroll";
import { RevealObserver } from "@/components/motion/reveal-observer";
import { Cursor } from "@/components/motion/cursor";
import { PageWipe } from "@/components/motion/page-wipe";
import { ld } from "@/lib/seo";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <MotionProvider>
      <SmoothScroll>
        <JsonLd data={[ld.organization(), ld.website()]} />
        <Header />
        <main id="main" tabIndex={-1} className="outline-none">
          {children}
        </main>
        <Footer />
        <RevealObserver />
        <Cursor />
        <PageWipe />
      </SmoothScroll>
    </MotionProvider>
  );
}
