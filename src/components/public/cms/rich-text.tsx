import Link from "next/link";
import { parseRichText, type Inline } from "@/domain/cms/text";
import { cn } from "@/lib/cn";

function Inlines({ items }: { items: Inline[] }) {
  return (
    <>
      {items.map((i, k) => {
        if (i.t === "strong") return <strong key={k} className="font-semibold text-grey-950">{i.v}</strong>;
        if (i.t === "em") return <em key={k} className="serif-em">{i.v}</em>;
        if (i.t === "link") {
          const external = i.href.startsWith("https://");
          return external ? (
            <a key={k} href={i.href} rel="noopener noreferrer" target="_blank" className="text-burgundy-700 underline decoration-pink-300 underline-offset-4 hover:decoration-burgundy-700">
              {i.v}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          ) : (
            <Link key={k} href={i.href} className="text-burgundy-700 underline decoration-pink-300 underline-offset-4 hover:decoration-burgundy-700">
              {i.v}
            </Link>
          );
        }
        return <span key={k}>{i.v}</span>;
      })}
    </>
  );
}

/** Renders the rich text format from parseRichText. No HTML from content ever reaches the page. */
export function RichText({ text, className }: { text: string; className?: string }) {
  const nodes = parseRichText(text);
  return (
    <div className={cn("space-y-5 text-grey-700", className)}>
      {nodes.map((n, i) =>
        n.t === "h" ? (
          <h3 key={i} className="pt-4 text-h3 text-grey-950">
            <Inlines items={n.c} />
          </h3>
        ) : n.t === "ul" ? (
          <ul key={i} className="space-y-2">
            {n.items.map((it, j) => (
              <li key={j} className="flex items-start gap-3">
                <span aria-hidden="true" className="mt-2.5 size-1.5 shrink-0 rotate-45 bg-pink-500" />
                <span>
                  <Inlines items={it} />
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p key={i}>
            <Inlines items={n.c} />
          </p>
        ),
      )}
    </div>
  );
}
