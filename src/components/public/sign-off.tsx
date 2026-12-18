"use client";

import { m, useScroll, useTransform } from "motion/react";
import { useRef } from "react";
import { ButtonLink } from "@/components/ui/button";
import { Magnetic } from "@/components/motion/magnetic";

/** Large serif sign-off that scales in as you reach the end of the page. */
export function SignOff() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end end"] });
  const scale = useTransform(scrollYProgress, [0, 1], [0.86, 1]);
  const y = useTransform(scrollYProgress, [0, 1], ["12%", "0%"]);

  return (
    <div ref={ref} className="flex flex-col items-start gap-10">
      <m.p
        style={{ scale, y, transformOrigin: "left bottom" }}
        className="font-display text-display text-white"
      >
        Let&apos;s build something <em className="serif-em">together.</em>
      </m.p>
      <Magnetic>
        <ButtonLink href="/contact" variant="inverse" size="lg" arrow>
          Start a conversation
        </ButtonLink>
      </Magnetic>
    </div>
  );
}
