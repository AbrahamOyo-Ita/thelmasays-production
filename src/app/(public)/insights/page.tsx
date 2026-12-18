import { ComingSoon } from "@/components/public/coming-soon";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({ title: "Insights", description: "Articles and resources from Thelma Benson on events, hiring, leadership and running a business in Nigeria.", path: "/insights", noindex: true });

export default function Page() {
  return <ComingSoon label="Insights" title={["Notes from ", { em: "the work." }]} intro="Practical articles on events, hiring, leadership and business, written from experience." when="First articles publish with the CMS in Week 2." />;
}
