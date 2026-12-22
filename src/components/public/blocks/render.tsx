import type { AnyBlock } from "@/domain/cms/blocks";
import { sectionNumbers, type PageDocument } from "@/domain/cms/pages";
import { emphasisParts } from "@/domain/cms/text";
import type { MediaMap } from "@/domain/cms/media-types";
import { ButtonLink } from "@/components/ui/button";
import { Hero } from "../hero";
import { ProofMarquee } from "../proof-marquee";
import { Businesses } from "../businesses";
import { FeaturedWork, Insights, Stats, Testimonials, Upcoming } from "../home-sections";
import { PageHero } from "../page-hero";
import { StackedServices } from "../stacked-services";
import { ComingSoon } from "../coming-soon";
import { pick } from "../cms/media";
import { Bio, Timeline, Values, WideImage } from "./about";
import { AreasBand, CleanTypes, ContactRoutes, ServiceCards, Steps } from "./services";
import { CtaBand, Faq, MediaBlock, RichTextBlock, VideoGallery } from "./general";

/** WEB-001: one component per block type. Hidden blocks render nothing; section numbers follow page order. */
function Block({ block, index, media }: { block: AnyBlock; index?: string; media: MediaMap }) {
  switch (block.type) {
    case "hero":
      return <Hero block={block} portrait={pick(media, block.portrait)} />;
    case "page_hero":
      return (
        <PageHero index={index ?? "01"} label={block.label} title={emphasisParts(block.title)} intro={block.intro || undefined}>
          {block.cta.label && block.cta.href && (
            <div className="mt-10 flex flex-wrap gap-3">
              <ButtonLink href={block.cta.href} size="lg" arrow>
                {block.cta.label}
              </ButtonLink>
            </div>
          )}
        </PageHero>
      );
    case "coming_soon":
      return <ComingSoon index={index} label={block.label} title={emphasisParts(block.title)} intro={block.intro} when={block.when} cta={block.cta} />;
    case "proof_strip":
      return <ProofMarquee block={block} />;
    case "businesses":
      return <Businesses block={block} index={index} media={media} />;
    case "featured_work":
      return <FeaturedWork block={block} index={index} media={media} />;
    case "upcoming":
      return <Upcoming block={block} media={media} />;
    case "stats":
      return <Stats block={block} index={index} media={media} />;
    case "testimonials":
      return <Testimonials block={block} index={index} media={media} />;
    case "insights":
      return <Insights block={block} index={index} media={media} />;
    case "bio":
      return <Bio block={block} media={media} />;
    case "values":
      return <Values block={block} index={index} media={media} />;
    case "timeline":
      return <Timeline block={block} index={index} media={media} />;
    case "wide_image":
      return <WideImage block={block} media={media} />;
    case "personal_services":
      return <StackedServices block={block} media={media} />;
    case "service_cards":
      return <ServiceCards block={block} media={media} />;
    case "clean_types":
      return <CleanTypes block={block} index={index} media={media} />;
    case "steps":
      return <Steps block={block} index={index} media={media} />;
    case "areas_band":
      return <AreasBand block={block} media={media} />;
    case "contact_routes":
      return <ContactRoutes block={block} media={media} />;
    case "rich_text":
      return <RichTextBlock block={block} index={index} media={media} />;
    case "media":
      return <MediaBlock block={block} media={media} />;
    case "video_gallery":
      return <VideoGallery block={block} index={index} media={media} />;
    case "cta_band":
      return <CtaBand block={block} media={media} />;
    case "faq":
      return <Faq block={block} index={index} media={media} />;
  }
}

export function RenderPage({ doc, media }: { doc: PageDocument; media: MediaMap }) {
  const numbers = sectionNumbers(doc);
  return (
    <>
      {doc.blocks
        .filter((b) => !b.hidden)
        .map((b) => (
          <Block key={b.id} block={b} index={numbers.get(b.id)} media={media} />
        ))}
    </>
  );
}
