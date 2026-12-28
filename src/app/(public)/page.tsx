import { Hero } from "@/components/public/hero";
import { IntroCurtain } from "@/components/public/intro-curtain";
import { ProofMarquee } from "@/components/public/proof-marquee";
import { Businesses } from "@/components/public/businesses";
import { FeaturedWork, Insights, Intro, Stats, Testimonials, Upcoming } from "@/components/public/home-sections";
import { JsonLd } from "@/components/public/json-ld";
import { loadArticles } from "@/domain/cms/public-articles";
import { loadBusinessCards } from "@/domain/cms/site-content";
import { ld, pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  description: "Thelma Benson: entrepreneur, speaker and host in Calabar, Nigeria. Book her for your event, hire her teams or join HerHaven.",
  path: "/",
});

/** WEB-014: the three latest articles refresh on publish and at least every 10 minutes. */
export const revalidate = 600;

export default async function HomePage() {
  const [insights, cards] = await Promise.all([loadArticles({ limit: 3 }), loadBusinessCards()]);
  return (
    <>
      <IntroCurtain />
      <JsonLd data={ld.person()} />
      <Hero />
      <ProofMarquee />
      <Intro />
      <Businesses items={cards} />
      <FeaturedWork />
      <Upcoming />
      <Stats />
      <Testimonials />
      <Insights articles={insights.articles} demo={insights.demo} />
    </>
  );
}
