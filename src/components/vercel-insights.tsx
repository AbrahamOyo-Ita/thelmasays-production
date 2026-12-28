import { InlineScript } from "@/components/inline-script";

/**
 * PRD section 22, D-075: Vercel Web Analytics (cookieless page views and events) and Speed Insights (real-visitor
 * Web Vitals), installed the way Vercel documents for plain HTML: a one-line queue each, then Vercel's own
 * scripts, loaded async so React treats them as resources and never re-creates them. No npm package. Page views on client navigation are tracked by the script itself.
 * Rendered on Vercel deployments only, so local runs and CI request nothing from `/_vercel/*`.
 */
const queues =
  "window.va=window.va||function(){(window.vaq=window.vaq||[]).push(arguments)};" +
  "window.si=window.si||function(){(window.siq=window.siq||[]).push(arguments)};";

export function VercelInsights() {
  return (
    <>
      <InlineScript html={queues} />
      <script async src="/_vercel/insights/script.js" />
      <script async src="/_vercel/speed-insights/script.js" />
    </>
  );
}
