import type { Metadata } from "next";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { ControlsDemo } from "@/components/ui/controls-demo";
import { DemoLabel, SectionLabel, StatusBadge, Tag } from "@/components/ui/labels";
import { AbstractArt } from "@/components/public/art";
import { Wordmark } from "@/components/public/wordmark";
import { DesignDemos } from "./demos";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore: plain JS module shared with the CI script
import { contrast, parseColorTokens } from "../../../scripts/contrast.mjs";

export const metadata: Metadata = { title: "Design system", robots: { index: false, follow: false } };

const groups: { name: string; tokens: string[] }[] = [
  { name: "Neutrals", tokens: ["white", "porcelain", "grey-100", "grey-200", "grey-300", "grey-500", "grey-700", "grey-950"] },
  { name: "Pink, the spice", tokens: ["pink-50", "pink-100", "pink-300", "pink-500"] },
  { name: "Burgundy", tokens: ["burgundy-500", "burgundy-700", "burgundy-900"] },
  { name: "Status", tokens: ["success-700", "success-50", "warning-700", "warning-50", "danger-700", "danger-50", "info-700", "info-50", "neutral-700", "neutral-50"] },
];

const type = [
  { token: "text-hero", sample: "When Thelma says it", cls: "font-display text-hero" },
  { token: "text-display", sample: "Bring Thelma into the room", cls: "font-display text-display" },
  { token: "text-h1", sample: "One standard, many doors", cls: "font-display text-h1" },
  { token: "text-h2", sample: "Rooms she has held", cls: "font-display text-h2" },
  { token: "text-h3", sample: "Annual leadership summit", cls: "font-display text-h3" },
  { token: "text-lead", sample: "Entrepreneur, speaker and host.", cls: "text-lead" },
  { token: "text-body (17)", sample: "Body copy on public pages is 17 px Manrope with generous leading.", cls: "text-body" },
  { token: "text-ui (16)", sample: "Admin copy is 16 px, calm and dense.", cls: "text-ui" },
  { token: "text-small", sample: "Labels, table cells and hints.", cls: "text-small" },
  { token: "text-micro", sample: "Badges and timestamps", cls: "text-micro" },
  { token: "eyebrow", sample: "01 / Services", cls: "eyebrow" },
];

export default function DesignPage() {
  const tokens: Record<string, string> = parseColorTokens(readFileSync(join(process.cwd(), "src/styles/tokens.css"), "utf8"));
  return (
    <main className="mx-auto max-w-6xl px-5 py-12 md:px-10">
      <header className="flex flex-wrap items-end justify-between gap-6 border-b hairline pb-10">
        <div>
          <Wordmark className="text-[2rem]" />
          <h1 className="mt-6 font-display text-h1">Design system</h1>
          <p className="mt-3 max-w-xl text-grey-700">Tokens, type, components and motion for the public site and the admin. Source: src/styles/tokens.css. Contrast is checked in CI.</p>
        </div>
        <DemoLabel />
      </header>

      <section aria-labelledby="color" className="py-14">
        <SectionLabel index="01">Colour</SectionLabel>
        <h2 id="color" className="mt-4 text-h2">Palette</h2>
        <p className="mt-2 text-grey-700">About 80% white and grey, 15% burgundy, 5% pink. Ratios show contrast against white.</p>
        {groups.map((g) => (
          <div key={g.name} className="mt-8">
            <h3 className="eyebrow font-sans text-grey-500">{g.name}</h3>
            <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
              {g.tokens.map((t) => {
                const hex = tokens[t] ?? "#000000";
                const r = contrast(hex, "#ffffff") as number;
                return (
                  <li key={t} className="overflow-hidden rounded-card border border-grey-200">
                    <div className="h-20" style={{ background: hex }} />
                    <div className="p-3 text-small">
                      <p className="font-semibold">{t}</p>
                      <p className="tabular text-grey-500">
                        {hex.toUpperCase()} · {r.toFixed(2)}:1
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        <div className="on-dark mt-8 rounded-card bg-burgundy-900 p-8 text-white">
          <p className="eyebrow text-pink-300">Dark band</p>
          <p className="mt-3 font-display text-h2">
            Use for one or two <em className="serif-em">dramatic</em> moments per page.
          </p>
          <p className="mt-3 text-pink-100">White and pink-100 text only.</p>
        </div>
      </section>

      <section aria-labelledby="type" className="border-t hairline py-14">
        <SectionLabel index="02">Typography</SectionLabel>
        <h2 id="type" className="mt-4 text-h2">Fraunces and Manrope</h2>
        <ul className="mt-8 divide-y divide-grey-200">
          {type.map((t) => (
            <li key={t.token} className="grid gap-2 py-5 md:grid-cols-[12rem_1fr] md:items-baseline">
              <code className="text-small text-grey-500">{t.token}</code>
              <p className={`${t.cls} truncate`}>{t.sample}</p>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-lead">
          Emphasis lives in <em className="serif-em">italic serif</em>, in burgundy or pink at display sizes. Money uses <span className="tabular font-semibold">₦1,240,000</span> tabular figures.
        </p>
      </section>

      <section aria-labelledby="buttons" className="border-t hairline py-14">
        <SectionLabel index="03">Components</SectionLabel>
        <h2 id="buttons" className="mt-4 text-h2">Buttons</h2>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="destructive">Refund ₦30,000</Button>
          <Button loading loadingLabel="Saving">
            Loading keeps width
          </Button>
          <Button disabled>Disabled</Button>
          <ButtonLink href="/design" arrow size="lg">
            Large with arrow
          </ButtonLink>
        </div>
        <p className="mt-3 text-small text-grey-500">Focus any button with Tab to see the 2 px burgundy focus ring. A disabled button always has a reason next to it.</p>

        <h3 className="mt-12 text-h3">Status badges</h3>
        <div className="mt-4 flex flex-wrap gap-2">
          <StatusBadge status="success">Confirmed</StatusBadge>
          <StatusBadge status="success">Paid</StatusBadge>
          <StatusBadge status="warning">Partially paid</StatusBadge>
          <StatusBadge status="danger">Exception</StatusBadge>
          <StatusBadge status="info">Quoted</StatusBadge>
          <StatusBadge status="neutral">Draft</StatusBadge>
          <Tag>Crystal Clean</Tag>
          <DemoLabel />
        </div>
        <p className="mt-3 text-small text-grey-500">Two badges side by side for operational and payment status. Dot plus label, never colour alone.</p>

        <h3 className="mt-12 text-h3">Inputs</h3>
        <div className="mt-4 grid gap-6 md:grid-cols-2">
          <Field id="d-name" label="Your name" hint="As it appears on your ID.">
            <Input id="d-name" placeholder="Ada Obi" aria-describedby="d-name-hint" />
          </Field>
          <Field id="d-phone" label="Phone number" error="Enter a Nigerian number like 0803 123 4567.">
            <Input id="d-phone" defaultValue="0803 12" aria-invalid aria-describedby="d-phone-error" />
          </Field>
          <Field id="d-area" label="Area" optional>
            <Select id="d-area" placeholder="Choose your area" options={[{ value: "calabar-municipal", label: "Calabar Municipal" }, { value: "calabar-south", label: "Calabar South" }]} />
          </Field>
          <Field id="d-notes" label="Access notes" optional>
            <Textarea id="d-notes" />
          </Field>
          <Field id="d-dis" label="Disabled input" hint="Locked after the quote is accepted.">
            <Input id="d-dis" disabled defaultValue="₦120,000" aria-describedby="d-dis-hint" />
          </Field>
        </div>

        <h3 className="mt-12 text-h3">Custom controls</h3>
        <p className="mt-2 text-small text-grey-500">Dropdown, date, date and time, number, search and checkbox. Built here, not browser defaults. Keyboard: arrows, Home, End, Page Up and Down, Enter, Escape.</p>
        <div className="mt-4">
          <ControlsDemo />
        </div>
      </section>

      <section aria-labelledby="motion" className="border-t hairline py-14">
        <SectionLabel index="04">Motion</SectionLabel>
        <h2 id="motion" className="mt-4 text-h2">Motion tokens and primitives</h2>
        <dl className="mt-6 grid gap-4 text-small sm:grid-cols-4">
          {[
            ["Micro", "200 ms"],
            ["Standard", "450 ms"],
            ["Reveal", "800 ms"],
            ["Intro", "1200 ms"],
          ].map(([k, v]) => (
            <div key={k} className="rounded-card bg-porcelain p-4">
              <dt className="text-grey-500">{k}</dt>
              <dd className="tabular mt-1 text-lg font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-small text-grey-500">Ease out cubic-bezier(0.22, 1, 0.36, 1). Scrubbed cubic-bezier(0.65, 0, 0.35, 1). Transform, opacity and clip-path only. Everything switches off under reduced motion.</p>
        <DesignDemos />
      </section>

      <section aria-labelledby="art" className="border-t hairline py-14">
        <SectionLabel index="05">Imagery</SectionLabel>
        <h2 id="art" className="mt-4 text-h2">Placeholder art</h2>
        <p className="mt-2 text-grey-700">Abstract brand shapes stand in until Thelma&apos;s portraits arrive. 24 px radius or full bleed.</p>
        <div className="mt-6 grid grid-cols-3 gap-3">
          {(["arch", "orb", "bands"] as const).map((v, i) => (
            <div key={v} className="aspect-[4/5] overflow-hidden rounded-media">
              <AbstractArt variant={v} tint={(["blush", "burgundy", "pink"] as const)[i]} />
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
