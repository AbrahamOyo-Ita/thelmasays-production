import { Header } from "@/components/public/header";
import { Footer } from "@/components/public/footer";
import { AnnouncementBar } from "@/components/public/announcement-bar";
import { JsonLd } from "@/components/public/json-ld";
import { RevealObserver } from "@/components/motion/reveal-observer";
import { ld } from "@/lib/seo";

/** Native scrolling, no cursor follower and no route wipe: the site answers the moment you scroll or tap (D-067). */
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <JsonLd data={[ld.organization(), ld.website()]} />
      <Header />
      <main id="main" tabIndex={-1} className="outline-none">
        {children}
      </main>
      <Footer />
      <AnnouncementBar />
      <RevealObserver />
    </>
  );
}
