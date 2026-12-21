import { PageHero } from "@/components/public/page-hero";
import { StackedServices } from "@/components/public/stacked-services";
import { JsonLd } from "@/components/public/json-ld";
import { loadServiceCards } from "@/domain/cms/site-content";
import { ld, pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Work with Thelma",
  description: "Book Thelma Benson as a keynote speaker, event host or coach, or commission ThelmaSays Productions. Request a quote today.",
  path: "/work-with-thelma",
});

/** WEB-005: card words and approved prices come from the content screen. */
export const revalidate = 600;

export default async function WorkWithThelmaPage() {
  const personalServices = await loadServiceCards();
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
      <StackedServices services={personalServices} />
    </>
  );
}
