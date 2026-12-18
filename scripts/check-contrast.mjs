#!/usr/bin/env node
/** CI: fail if any declared text token pair is below WCAG AA (4.5:1 normal, 3:1 large). */
import { readFileSync } from "node:fs";
import { contrast, parseColorTokens } from "./contrast.mjs";

const tokens = parseColorTokens(readFileSync(new URL("../src/styles/tokens.css", import.meta.url), "utf8"));
const { pairs } = JSON.parse(readFileSync(new URL("../src/styles/contrast-pairs.json", import.meta.url), "utf8"));

let failed = 0;
for (const [fg, bg, size] of pairs) {
  if (!tokens[fg] || !tokens[bg]) {
    console.error(`✗ Unknown token in pair: ${fg} on ${bg}`);
    failed++;
    continue;
  }
  const ratio = contrast(tokens[fg], tokens[bg]);
  const min = size === "large" ? 3 : 4.5;
  const ok = ratio >= min;
  if (!ok) failed++;
  console.log(`${ok ? "✓" : "✗"} ${fg.padEnd(13)} on ${bg.padEnd(13)} ${ratio.toFixed(2).padStart(5)}:1  (min ${min}, ${size})`);
}
if (failed) {
  console.error(`\n${failed} pair(s) fail WCAG AA.`);
  process.exit(1);
}
console.log(`\nAll ${pairs.length} text pairs pass WCAG AA.`);
