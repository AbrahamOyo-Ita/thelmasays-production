"use client";

import { useEffect } from "react";
import type { BootstrapWindow } from "@/lib/observability-bootstrap"; // type only: the reporter itself is inline (D-075)

/**
 * For error.tsx boundaries: report the error the boundary caught, once. The reporter (scrubbing, beacon, the
 * per-page cap) is installed before first paint by `observabilityBootstrap` in the root layout.
 */
export function useReportBoundaryError(error: Error & { digest?: string }): void {
  useEffect(() => {
    (window as unknown as BootstrapWindow).__tsReport?.("boundary", error, error.digest);
  }, [error]);
}
