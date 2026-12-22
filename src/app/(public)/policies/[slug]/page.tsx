import { notFound } from "next/navigation";
import { PageHero } from "@/components/public/page-hero";
import { ArticleBody } from "@/components/public/articles";
import { ButtonLink } from "@/components/ui/button";
import { isPolicySlug, loadPolicy, POLICY_SLUGS, POLICY_TITLE } from "@/domain/cms/site-content";
import { pageMetadata } from "@/lib/seo";
import { formatDate } from "@/lib/time";

/** WEB-005: policies are edited and versioned in the content screen. Until a reviewed version is published, say so. */
export const revalidate = 600;
export const dynamicParams = false;
export const generateStaticParams = () => POLICY_SLUGS.map((slug) => ({ slug }));

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!isPolicySlug(slug)) return {};
  return pageMetadata({ title: POLICY_TITLE[slug], description: `The ThelmaSays ${POLICY_TITLE[slug].toLowerCase()}: what we do, what you can expect and how to reach us.`, path: `/policies/${slug}` });
}

export default async function PolicyPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!isPolicySlug(slug)) notFound();
  const policy = await loadPolicy(slug);
  return (
    <>
      <PageHero index="§" label="Policies" title={[policy?.title ?? POLICY_TITLE[slug]]} intro={policy ? `Version ${policy.version}, published ${formatDate(policy.publishedAt)}.` : undefined} />
      <section className="container-x pb-[var(--section-y)]">
        {policy ? (
          <ArticleBody body={policy.body} className="mx-auto max-w-[42rem]" />
        ) : (
          <div className="mx-auto max-w-[42rem] rounded-card bg-porcelain p-8 md:p-10">
            <p className="text-h3 font-display">This policy is in legal review.</p>
            <p className="mt-3 text-grey-700">The reviewed text appears here as soon as it is approved. Questions in the meantime? Send us a message.</p>
            <ButtonLink href="/contact" className="mt-6" arrow>Ask a question</ButtonLink>
          </div>
        )}
      </section>
    </>
  );
}
