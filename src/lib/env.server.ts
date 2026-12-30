import "server-only";
import { site } from "@/lib/site";

/** SEC-01: server-only configuration. Importing this from a client component fails the build. */
function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing server env ${name}`);
  return v;
}

export const serverEnv = {
  vapid: () => ({
    publicKey: required("NEXT_PUBLIC_VAPID_PUBLIC_KEY"),
    privateKey: required("VAPID_PRIVATE_KEY"),
    subject: process.env.VAPID_SUBJECT || `mailto:${site.email}`,
  }),
};
