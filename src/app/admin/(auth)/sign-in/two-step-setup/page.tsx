import type { Metadata } from "next";
import { NotConnectedNotice } from "@/components/admin/auth/not-connected";
import { TwoStepSetup } from "@/components/admin/auth/forms";
import { safeNext } from "@/lib/auth/gate";
import { authConfigured } from "@/lib/supabase/config";
import { AuthHeading, one, type Search } from "../../heading";

export const metadata: Metadata = { title: "Set up two-step verification" };

export default async function TwoStepSetupPage({ searchParams }: { searchParams: Promise<Search> }) {
  const next = safeNext(one((await searchParams).next));
  return (
    <>
      {!authConfigured() && <NotConnectedNotice />}
      <AuthHeading
        title="Set up two-step verification"
        lead="Your role can see money or private records, so you confirm each sign-in with a code from your phone. It takes about a minute."
      />
      <TwoStepSetup next={next} />
    </>
  );
}
