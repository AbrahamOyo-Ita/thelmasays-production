import { PageHero } from "@/components/public/page-hero";
import { NewsletterStep } from "@/components/public/newsletter-step";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({ title: "Confirm your email", description: "Manage your letters from Thelma Benson.", path: "/newsletter/confirm", noindex: true });

/** WEB-011 */
export default async function Page({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const token = ((await searchParams).t ?? "").slice(0, 64);
  return (
    <PageHero index="05" label="Letters" title={["Confirm your ", { em: "letters." }]} intro="One tap and the next letter from Thelma comes straight to your inbox.">
      <div className="mt-10 max-w-xl">
        {token ? <NewsletterStep mode="confirm" token={token} /> : <p className="text-grey-700">This link is incomplete. Open it again from your email.</p>}
      </div>
    </PageHero>
  );
}
