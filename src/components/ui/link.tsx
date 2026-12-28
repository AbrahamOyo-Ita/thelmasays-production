"use client";

import NextLink from "next/link";
import { useRouter } from "next/navigation";
import type { ComponentProps } from "react";

type Props = ComponentProps<typeof NextLink>;

/**
 * D-075 (NFR-PERF-02): links prefetch on intent, not on sight. By default `next/link` downloads the code of every
 * page whose link scrolls into view, which on a phone is most of the nav and footer. Here a page is prefetched when
 * the pointer rests on its link, a finger touches it, or it takes keyboard focus: early enough that the tap still
 * opens instantly, without spending data on pages nobody opens. An explicit `prefetch` prop keeps Next's behaviour.
 */
export default function Link({ prefetch, href, onMouseEnter, onTouchStart, onFocus, ...rest }: Props) {
  const router = useRouter();
  if (prefetch !== undefined && prefetch !== null && prefetch !== "auto") {
    return <NextLink href={href} prefetch={prefetch} onMouseEnter={onMouseEnter} onTouchStart={onTouchStart} onFocus={onFocus} {...rest} />;
  }
  const warm = () => {
    if (typeof href === "string" && href.startsWith("/") && !href.startsWith("//")) router.prefetch(href);
  };
  return (
    <NextLink
      href={href}
      prefetch={false}
      onMouseEnter={(e) => {
        warm();
        onMouseEnter?.(e);
      }}
      onTouchStart={(e) => {
        warm();
        onTouchStart?.(e);
      }}
      onFocus={(e) => {
        warm();
        onFocus?.(e);
      }}
      {...rest}
    />
  );
}
