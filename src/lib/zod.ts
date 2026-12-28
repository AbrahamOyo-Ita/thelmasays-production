import { z } from "zod";

/**
 * One Zod for the whole app. The Content Security Policy blocks eval, and Zod's JIT probes for it with
 * `Function("")`, which the browser reports as a policy violation (Lighthouse Best Practices). Jitless mode
 * skips the probe and the generated parsers; parsing stays correct, only marginally slower.
 */
z.config({ jitless: true });

export { z };
