"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { SplitWords } from "@/components/motion/split-words";
import { CountUp } from "@/components/motion/count-up";
import { Magnetic } from "@/components/motion/magnetic";
import { MotionProvider } from "@/components/motion/motion-provider";
import { RevealObserver } from "@/components/motion/reveal-observer";
import { AbstractArt } from "@/components/public/abstract-art";

export function DesignDemos() {
  const [k, setK] = useState(0);
  return (
    <MotionProvider>
      <div className="mt-8 flex items-center gap-3">
        <Button variant="secondary" onClick={() => setK((x) => x + 1)}>
          Replay demos
        </Button>
      </div>
      <div key={k} className="mt-8 grid gap-8 md:grid-cols-3">
        <div className="rounded-card border border-grey-200 p-6">
          <p className="eyebrow text-grey-500">Split words</p>
          <SplitWords as="p" className="mt-4 font-display text-h3" parts={["Words rise ", { em: "on enter." }]} />
        </div>
        <div className="rounded-card border border-grey-200 p-6">
          <p className="eyebrow text-grey-500">Image reveal</p>
          <div data-image-reveal className="mt-4 aspect-[4/3] overflow-hidden rounded-media">
            <AbstractArt tint="pink" variant="orb" />
          </div>
        </div>
        <div className="rounded-card border border-grey-200 p-6">
          <p className="eyebrow text-grey-500">Count up and magnetic</p>
          <p className="mt-4 font-display text-h1">
            <CountUp value={1240} suffix="+" />
          </p>
          <div className="mt-4">
            <Magnetic>
              <Button>Hover me</Button>
            </Magnetic>
          </div>
        </div>
      </div>
      <RevealObserver />
    </MotionProvider>
  );
}
