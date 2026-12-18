import { ComingSoon } from "@/components/public/coming-soon";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({ title: "HerHaven", description: "HerHaven: mentorship, leadership and membership programmes for women, led by Thelma Benson.", path: "/herhaven", noindex: true });

export default function Page() {
  return <ComingSoon label="HerHaven" title={["A haven for women ", { em: "who build." }]} intro="Mentorship, leadership and membership programmes, plus the annual HerHaven Conference." when="Programmes open in Release 3." />;
}
