import { ArticleCardView } from "@/components/public/articles";
import { picnicUpcoming } from "@/components/public/picnic/feature";
import Image from "@/components/ui/image";
import { AbstractArt } from "@/components/public/abstract-art";
import { picnic } from "@/content/vision-board-picnic";
import type { ArticleCard } from "@/domain/cms/articles";
import Link from "@/components/ui/link";
import { demoStats, demoTestimonials } from "@/content/demo";
import { DemoLabel, SectionLabel } from "@/components/ui/labels";
import { ButtonLink } from "@/components/ui/button";
import { SplitWords } from "@/components/motion/split-words";
import { CountUp } from "@/components/motion/count-up";
import { SubscribeForm } from "./subscribe-form";
import { VideoPlayer } from "./cms/video-player";
import { featuredVideos } from "@/domain/cms/media-library";
import type { ResolvedVideo } from "@/domain/cms/media-types";

const radioVideo: ResolvedVideo = {
  kind: "video", source: "youtube", title: "Friday Turnup with Thelma Benson on Unical Radio International",
  externalId: "RK5SynzkE00", url: "https://www.youtube.com/watch?v=RK5SynzkE00",
  orientation: "landscape", poster: "/images/work/friday-turnup.jpg",
};

export async function FeaturedWork() {
  const added = (await featuredVideos()).filter((v) => !(v.source === "youtube" && v.externalId === radioVideo.externalId));
  const videos = [radioVideo, ...added];
  return (
    <section id="featured-work" aria-labelledby="work-title" className="section-y-lg scroll-mt-20 bg-porcelain">
      <div className="container-x">
        <div className="mb-14 flex flex-wrap items-end justify-between gap-6">
          <div>
            <SectionLabel index="02">Watch her at work</SectionLabel>
            <SplitWords as="h2" id="work-title" className="mt-6 text-h1" parts={["Rooms she has ", { em: "held." }]} />
          </div>
        </div>
        <div className={videos.length > 1 ? "grid gap-8 lg:grid-cols-2" : ""}>
          {videos.map((video, i) => <figure key={video.externalId ?? video.src ?? i}>
            <VideoPlayer video={video} className="rounded-media" />
            <figcaption className="mt-5 flex items-baseline justify-between gap-6 border-t hairline pt-4">
              <span className="font-display text-h3">{i === 0 ? "Friday Turnup" : video.title}</span>
              <span className="text-small text-grey-500">{i === 0 ? "Broadcast · Unical Radio International" : video.source}</span>
            </figcaption>
          </figure>)}
        </div>
      </div>
    </section>
  );
}

/**
 * D-066: a two-tone statement and one way in (the contact page), beside two real images: what is next, and her voice on air.
 */
export function Intro() {
  const upcoming = picnicUpcoming();
  return (
    <section aria-labelledby="intro-title" className="section-y">
      <div className="container-x grid items-center gap-12 lg:grid-cols-12 lg:gap-10">
        <div className="lg:col-span-6">
          <h2 id="intro-title" className="text-[clamp(1.75rem,1.25rem+1.9vw,2.875rem)] leading-[1.12] font-medium tracking-[-0.035em] text-grey-950" data-reveal>
            Thelma builds businesses that look after people.{" "}
            <span className="text-grey-500">If you are ready to bring her into your room, or your space into her care, </span>
            <em className="serif-em">let&apos;s talk.</em>
          </h2>
          <div className="mt-10" data-reveal style={{ ["--i" as string]: 1 }}>
            <ButtonLink href="/contact" size="lg" arrow variant="primary" className="bg-grey-950 hover:bg-burgundy-900">
              Start a conversation
            </ButtonLink>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4 lg:col-span-6 lg:gap-5">
          <Link href={upcoming ? picnic.path : "/herhaven"} className="intro-tile group" data-image-reveal>
            {upcoming ? (
              <Image src={picnic.flyer.src} alt="" fill sizes="(min-width: 1024px) 20rem, 45vw" className="object-cover object-top transition-transform duration-[800ms] ease-out group-hover:scale-[1.04]" />
            ) : (
              <AbstractArt tint="blush" variant="orb" />
            )}
            <span className="intro-tile-label">
              <span className="hidden text-micro text-grey-700 md:block">{upcoming ? "Next up at HerHaven" : "Community"}</span>
              <span className="block text-small font-semibold text-grey-950">{upcoming ? picnic.name : "HerHaven"}</span>
            </span>
          </Link>
          <Link href="#featured-work" className="intro-tile group" data-image-reveal>
            <Image src="/images/work/friday-turnup.jpg" alt="" fill sizes="(min-width: 1024px) 20rem, 45vw" className="object-cover transition-transform duration-[800ms] ease-out group-hover:scale-[1.04]" />
            <span className="intro-tile-label">
              <span className="hidden text-micro text-grey-700 md:block">On air</span>
              <span className="block text-small font-semibold text-grey-950">Friday Turnup</span>
            </span>
          </Link>
        </div>
      </div>
    </section>
  );
}

/**
 * PRD: hidden when there is no upcoming item. The Vision Board Picnic shows until its day is over (D-065);
 * after that staging shows a demo intake so the layout can be reviewed.
 */
export function Upcoming() {
  // While the picnic is upcoming, the home intro already carries it (D-066), so this slot stays quiet.
  if (picnicUpcoming()) return null;
  return (
    <section aria-labelledby="upcoming-title" className="section-y">
      <div className="container-x">
        <div className="grid-12 items-center gap-y-8 rounded-media bg-pink-50 p-8 md:p-14">
          <div className="col-span-12 md:col-span-2">
            <p className="eyebrow text-burgundy-700">Next up</p>
          </div>
          <div className="col-span-12 md:col-span-6">
            <h2 id="upcoming-title" className="text-h2" data-reveal>
              HerHaven Mentorship: <em className="serif-em">next intake</em>
            </h2>
            <p className="mt-3 text-grey-700" data-reveal style={{ ["--i" as string]: 1 }}>
              Dates are being set now. Leave your email and you will hear first.
            </p>
            <DemoLabel className="mt-4" />
          </div>
          <div className="col-span-12 md:col-span-4 md:justify-self-end">
            <ButtonLink href="/herhaven" size="lg" variant="secondary" arrow>
              Get intake updates
            </ButtonLink>
          </div>
        </div>
      </div>
    </section>
  );
}

export function Stats() {
  return (
    <section aria-labelledby="stats-title" className="on-dark section-y-lg bg-burgundy-900 text-white">
      <div className="container-x">
        <div className="mx-auto flex max-w-4xl flex-col items-center text-center">
          <SectionLabel tone="dark">Her track record, in numbers</SectionLabel>
          <h2 id="stats-title" className="mt-6 text-[clamp(1.75rem,1.2rem+2.2vw,3.25rem)] leading-[1.12] font-medium tracking-[-0.035em] text-balance" data-reveal>
            Quiet work, <em className="serif-em text-pink-300">loud results.</em>{" "}
            <span className="text-white/60">Six businesses held to one standard, and the numbers that show it.</span>
          </h2>
          <DemoLabel tone="dark" className="mt-6" />
        </div>
        <dl className="mt-16 grid grid-cols-1 border-t border-white/15 sm:grid-cols-2 lg:grid-cols-4">
          {demoStats.map((s, i) => (
            <div key={s.label} className="flex flex-col-reverse gap-3 border-b border-white/15 py-8 sm:pr-8 lg:border-b-0 lg:border-r lg:last:border-r-0 lg:[&:not(:first-child)]:pl-8" data-reveal style={{ ["--i" as string]: i }}>
              <dt className="text-small text-pink-100">
                {s.label}
                {!s.real && <span className="ml-2 text-pink-300">(demo)</span>}
              </dt>
              <dd className="tabular font-display text-[clamp(3.25rem,2.25rem+2.6vw,5rem)] leading-none tracking-[-0.045em] text-white">
                <CountUp value={s.value} suffix={s.suffix} />
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

/**
 * Kind words as a bento: the strongest line large on burgundy, two quieter cards beside it.
 * Each card names the service it is about and links to it, so a quote is also a way in.
 */
export function Testimonials() {
  const [lead, ...rest] = demoTestimonials;
  return (
    <section aria-labelledby="voices-title" className="section-y-lg">
      <div className="container-x">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <SectionLabel index="04">What clients say about her work</SectionLabel>
            <SplitWords as="h2" id="voices-title" className="mt-6 text-h1" parts={["In their ", { em: "words." }]} />
          </div>
          <DemoLabel />
        </div>
        <ul className="mt-14 grid gap-4 lg:grid-cols-12 lg:grid-rows-2">
          {lead && (
            <li data-reveal className="lg:col-span-7 lg:row-span-2">
              <Quote t={lead} lead />
            </li>
          )}
          {rest.map((t, i) => (
            <li key={t.role} data-reveal style={{ ["--i" as string]: i + 1 }} className="lg:col-span-5">
              <Quote t={t} tone={i === 0 ? "blush" : "plain"} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

type Voice = (typeof demoTestimonials)[number];

function Quote({ t, lead = false, tone = "plain" }: { t: Voice; lead?: boolean; tone?: "blush" | "plain" }) {
  const surface = lead ? "on-dark bg-burgundy-900 text-white" : tone === "blush" ? "bg-pink-50 text-grey-950" : "bg-porcelain text-grey-950 ring-1 ring-grey-200";
  return (
    <figure className={`voice relative flex h-full flex-col justify-between gap-10 overflow-hidden rounded-[2rem] p-7 md:p-10 ${surface}`}>
      {lead && <span aria-hidden="true" className="voice-glow" />}
      <div className="relative">
        <span aria-hidden="true" className={`voice-mark block ${lead ? "text-pink-300" : "text-pink-500"}`}>&ldquo;</span>
        <blockquote
          className={
            lead
              ? "mt-2 text-[clamp(1.75rem,1.1rem+2.2vw,3rem)] leading-[1.12] font-medium tracking-[-0.025em] text-balance"
              : "mt-1 text-[1.25rem] leading-snug font-medium tracking-[-0.015em] text-pretty"
          }
        >
          {t.quote}
        </blockquote>
      </div>
      <figcaption className="relative flex flex-wrap items-center justify-between gap-4">
        <span className="flex items-center gap-3">
          <span aria-hidden="true" className={`grid size-11 place-items-center rounded-full font-serif text-[1.375rem] italic ${lead ? "bg-pink-300 text-burgundy-900" : "bg-burgundy-700 text-white"}`}>
            {t.role.charAt(0)}
          </span>
          <span className="text-small">
            <span className="block font-semibold">{t.who}</span>
            <span className={lead ? "text-pink-100" : "text-grey-700"}>{t.role}</span>
          </span>
        </span>
        <Link
          href={t.href}
          className={`inline-flex min-h-11 items-center rounded-pill px-4 text-small font-semibold transition-colors duration-[200ms] ${lead ? "bg-white/10 text-white hover:bg-white/20" : "bg-white text-burgundy-700 ring-1 ring-grey-200 hover:bg-pink-100"}`}
        >
          {t.service}
          <span className="sr-only">: see the service</span>
        </Link>
      </figcaption>
    </figure>
  );
}

export function Insights({ articles, demo }: { articles: ArticleCard[]; demo: boolean }) {
  return (
    <section aria-labelledby="insights-title" className="section-y-lg border-t hairline">
      <div className="container-x">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <SectionLabel index="05">Articles and newsletter</SectionLabel>
            <SplitWords as="h2" id="insights-title" className="mt-6 text-h1" parts={["Notes from ", { em: "the work." }]} />
          </div>
          <div className="flex items-center gap-4">
            {demo && <DemoLabel />}
            {articles.length > 0 && <Link href="/insights" className="link-soft">All articles</Link>}
          </div>
        </div>
        {articles.length > 0 && (
          <ul className="mt-14 grid gap-10 md:grid-cols-3 md:gap-8">
            {articles.slice(0, 3).map((a, i) => <li key={a.slug}><ArticleCardView article={a} index={i} /></li>)}
          </ul>
        )}
        <div className="mt-20 grid-12 items-center gap-y-8 border-t hairline pt-14">
          <div className="col-span-12 md:col-span-5">
            <h3 className="text-h2">
              Letters from <em className="serif-em">Thelma</em>
            </h3>
            <p className="mt-3 text-grey-700">One useful email a month. No noise. Leave any time.</p>
          </div>
          <div className="col-span-12 md:col-span-6 md:col-start-7">
            <SubscribeForm />
          </div>
        </div>
      </div>
    </section>
  );
}
