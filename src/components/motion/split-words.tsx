import { Fragment, createElement, type ReactNode } from "react";
import { cn } from "@/lib/cn";

type Part = string | { em: string };

/**
 * Server-rendered word split. Each word sits in its own mask and rises on enter.
 * Pass parts so an emphasis word can render in italic serif. Screen readers get the plain sentence.
 */
export function SplitWords({
  as = "h2",
  parts,
  className,
  id,
  mode = "reveal",
}: {
  as?: "h1" | "h2" | "h3" | "p";
  parts: Part[];
  className?: string;
  id?: string;
  /** reveal: hidden until scrolled into view. intro: painted in the first frame, settles on load (use for H1s). */
  mode?: "reveal" | "intro";
}) {
  let i = 0;
  const label = parts.map((p) => (typeof p === "string" ? p : p.em)).join("").replace(/\s+/g, " ").trim();
  const words: ReactNode[] = [];
  for (const p of parts) {
    const text = typeof p === "string" ? p : p.em;
    const isEm = typeof p !== "string";
    const tokens = text.split(/(\s+)/);
    for (const t of tokens) {
      if (!t) continue;
      if (/^\s+$/.test(t)) {
        words.push(" ");
        continue;
      }
      const idx = i++;
      words.push(
        <span className="w" key={`${idx}-${t}`} aria-hidden="true">
          <span style={{ ["--i" as string]: idx }}>{isEm ? <em className="serif-em">{t}</em> : t}</span>
        </span>,
      );
    }
  }
  const attrs = mode === "reveal" ? { "data-split": "" } : { "data-split-intro": "" };
  return createElement(
    as,
    { className: cn(className), ...attrs, id },
    <Fragment>
      <span className="sr-only">{label}</span>
      {words}
    </Fragment>,
  );
}
