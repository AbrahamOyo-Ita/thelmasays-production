import { Hero } from "@/components/public/hero";
import { IntroCurtain } from "@/components/public/intro-curtain";
import { ProofMarquee } from "@/components/public/proof-marquee";
import { Businesses } from "@/components/public/businesses";
import { FeaturedWork, Insights, Stats, Testimonials, Upcoming } from "@/components/public/home-sections";
import { JsonLd } from "@/components/public/json-ld";
import { ld, pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  description: "Thelma Benson: entrepreneur, speaker and host in Calabar, Nigeria. Book her for your event, hire her teams or join HerHaven.",
  path: "/",
});

export default function HomePage() {
  return (
    <>
      <IntroCurtain />
      <JsonLd data={ld.person()} />
      <Hero />
      <ProofMarquee />
      <Businesses />
      <FeaturedWork />
      <Upcoming />
      <Stats />
      <Testimonials />
      <Insights />
    </>
  );
}
