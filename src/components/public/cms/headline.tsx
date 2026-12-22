import { Fragment } from "react";
import { SplitWords } from "@/components/motion/split-words";
import { emphasisParts } from "@/domain/cms/text";

/** Content headline: `*word*` renders in italic burgundy, with the word-rise reveal. */
export function Headline({ text, as = "h2", id, className, mode }: { text: string; as?: "h1" | "h2" | "h3" | "p"; id?: string; className?: string; mode?: "reveal" | "intro" }) {
  return <SplitWords as={as} id={id} className={className} mode={mode} parts={emphasisParts(text)} />;
}

/** Same emphasis, without the word animation (small headings, captions). */
export function EmText({ text }: { text: string }) {
  return (
    <>
      {emphasisParts(text).map((p, i) =>
        typeof p === "string" ? (
          <Fragment key={i}>{p}</Fragment>
        ) : (
          <em key={i} className="serif-em">
            {p.em}
          </em>
        ),
      )}
    </>
  );
}
