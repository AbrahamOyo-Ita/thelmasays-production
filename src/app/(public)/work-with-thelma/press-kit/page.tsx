import Image from "@/components/ui/image";
import Link from "@/components/ui/link";
import { pressKit } from "@/content/press-kit";
import { DemoLabel } from "@/components/ui/labels";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({ title: "Thelma press kit",
  description: "Biography, headshots and speaking topics for Thelma Benson.",
  path: "/work-with-thelma/press-kit" });

export default function PressKitPage() {
  const complete = Boolean(pressKit.bio.text && pressKit.bio.downloadPath &&
    pressKit.headshotPrimary.imagePath && pressKit.headshotPrimary.downloadPath &&
    pressKit.headshotSecondary.imagePath && pressKit.headshotSecondary.downloadPath &&
    pressKit.topics.items.length && pressKit.topics.downloadPath);
  return <section className="pt-8 pb-[var(--section-y)] md:pt-16"><div className="container-x">
    <div className="mx-auto mb-12 max-w-2xl"><p className="eyebrow text-burgundy-700">Work with Thelma</p>
      <h1 className="mt-4 text-h1">Press kit</h1>
      <p className="mt-4 text-grey-700">Biography, headshots and speaking topics for organisers and media.</p>
      {!complete && <DemoLabel className="mt-4" />}
    </div>
    <div className="mx-auto grid max-w-5xl gap-6 md:grid-cols-2">
      <section className="rounded-card bg-grey-100 p-6"><h2 className="font-display text-h3">{pressKit.bio.title}</h2>
        {pressKit.bio.text ? <p className="mt-4 whitespace-pre-line text-grey-700">{pressKit.bio.text}</p> :
          <p className="mt-4 text-grey-700">Approved biography pending.</p>}
        {pressKit.bio.downloadPath && <Link href={pressKit.bio.downloadPath} download className="mt-5 inline-flex min-h-11 items-center rounded-pill bg-burgundy-700 px-5 font-semibold text-white">Download biography</Link>}
      </section>
      <section className="rounded-card bg-grey-100 p-6"><h2 className="font-display text-h3">{pressKit.topics.title}</h2>
        {pressKit.topics.items.length ? <ul className="mt-4 list-disc space-y-2 pl-5 text-grey-700">{pressKit.topics.items.map((topic) => <li key={topic}>{topic}</li>)}</ul> :
          <p className="mt-4 text-grey-700">Approved speaking topics pending.</p>}
        {pressKit.topics.downloadPath && <Link href={pressKit.topics.downloadPath} download className="mt-5 inline-flex min-h-11 items-center rounded-pill bg-burgundy-700 px-5 font-semibold text-white">Download topic list</Link>}
      </section>
      {[pressKit.headshotPrimary, pressKit.headshotSecondary].map((slot) => <section key={slot.title} className="rounded-card bg-grey-100 p-6">
        <h2 className="font-display text-h3">{slot.title}</h2>
        {slot.imagePath ? <Image src={slot.imagePath} alt={`Thelma Benson ${slot.title.toLowerCase()}`} width={800} height={1000}
          className="mt-4 aspect-[4/5] w-full rounded-media object-cover" /> :
          <div className="mt-4 flex aspect-[4/5] items-center justify-center rounded-media bg-grey-200 text-grey-700">Approved headshot pending</div>}
        {slot.downloadPath && <Link href={slot.downloadPath} download className="mt-5 inline-flex min-h-11 items-center rounded-pill bg-burgundy-700 px-5 font-semibold text-white">Download {slot.title.toLowerCase()}</Link>}
      </section>)}
    </div>
  </div></section>;
}
