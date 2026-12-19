import { PageHero } from "@/components/public/page-hero";
import { StackedServices } from "@/components/public/stacked-services";
import { JsonLd } from "@/components/public/json-ld";
import { personalServices } from "@/content/demo";
import { ld, pageMetadata } from "@/lib/seo";
import { ButtonLink } from "@/components/ui/button";

export const metadata = pageMetadata({
  title: "Work with Thelma",
  description: "Book Thelma Benson as a keynote speaker, event host or coach, or commission ThelmaSays Productions. Request a quote today.",
  path: "/work-with-thelma",
});

export default function WorkWithThelmaPage() {
  return (
    <>
      <JsonLd
        data={[
          ...personalServices.map((s) =>
            ld.service({ name: `${s.name} with Thelma Benson`, description: s.promise, path: `/work-with-thelma#${s.id}`, serviceType: s.name }),
          ),
          ld.breadcrumbs([
            { name: "Home", path: "/" },
            { name: "Work with Thelma", path: "/work-with-thelma" },
          ]),
        ]}
      />
      <PageHero
        index="01"
        label="Work with Thelma"
        title={["Bring Thelma ", { em: "into the room." }]}
        intro="Four ways to work with her directly. Every engagement starts with a short request, then a clear quote. No back and forth in the DMs."
      />
      <StackedServices />
      <section className="container-x pb-[var(--section-y)]">
        <div className="rounded-card bg-grey-100 p-6 md:p-10">
          <h2 className="font-display text-h3">For organisers and media</h2>
          <p className="mt-3 max-w-xl text-grey-700">Find Thelma&apos;s biography, headshots and speaking topics in one place.</p>
          <ButtonLink href="/work-with-thelma/press-kit" className="mt-5">Open press kit</ButtonLink>
        </div>
      </section>
    </>
  );
}
