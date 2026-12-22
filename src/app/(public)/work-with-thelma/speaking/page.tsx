import { EngagementRequestForm } from "@/components/public/engagement-request-form";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({ title: "Request Thelma to speak",
  description: "Tell us about your audience and request Thelma to speak at your event.", path: "/work-with-thelma/speaking" });

export default function SpeakingRequestPage() {
  return <section className="pt-8 pb-[var(--section-y)] md:pt-16"><div className="container-x">
    <div className="mx-auto mb-12 max-w-2xl"><p className="eyebrow text-burgundy-700">Speaking</p>
      <h1 className="mt-4 text-h1">Request Thelma to speak</h1>
      <p className="mt-4 text-grey-700">Tell us about your event and audience. We will check the details and reply with the next steps.</p>
    </div><div className="mx-auto max-w-3xl"><EngagementRequestForm unit="speaking" /></div>
  </div></section>;
}
