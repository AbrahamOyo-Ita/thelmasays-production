import { ComingSoon } from "@/components/public/coming-soon";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({ title: "Jobs", description: "Open roles placed by the ThelmaSays Recruitment Academy. Apply once, track your status, keep your data private.", path: "/jobs", noindex: true });

export default function Page() {
  return <ComingSoon label="Jobs" title={["Your next role, ", { em: "fairly found." }]} intro="Vacancies from employers we have vetted. Apply once from your phone and follow every step." when="Vacancies open in Release 2." />;
}
