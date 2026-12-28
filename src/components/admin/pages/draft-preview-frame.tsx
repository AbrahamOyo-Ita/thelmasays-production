"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

const WIDTHS = { Phone: 390, Tablet: 768, Desktop: 1280 } as const;
type Size = keyof typeof WIDTHS;

export function DraftPreviewFrame({ src, title }: { src: string; title: string }) {
  const [size, setSize] = useState<Size>("Phone");
  return (
    <div className="mt-6">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Preview width">
        {(Object.keys(WIDTHS) as Size[]).map((name) => (
          <Button key={name} type="button" variant={size === name ? "primary" : "secondary"} onClick={() => setSize(name)} aria-pressed={size === name}>{name} ({WIDTHS[name]} px)</Button>
        ))}
      </div>
      <div className="mt-4 overflow-x-auto rounded-card border border-grey-200 bg-grey-100 p-3 md:p-6">
        <iframe
          key={src}
          src={src}
          title={`Draft preview of ${title}`}
          style={{ width: WIDTHS[size], maxWidth: "none" }}
          className="mx-auto block h-[min(76vh,850px)] border border-grey-200 bg-white shadow-sm"
        />
      </div>
    </div>
  );
}
