import type { Metadata } from "next";
import Link from "next/link";
import { createHash } from "node:crypto";
import { NotConnectedNotice } from "@/components/admin/auth/not-connected";
import { AcceptInviteForm, InviteSignUpForm } from "@/components/admin/auth/forms";
import { getActor } from "@/lib/auth/actor";
import { databaseConfigured, withTx } from "@/lib/db/server";
import { formatDate, formatTime } from "@/lib/time";
import { authConfigured } from "@/lib/supabase/config";
import { AuthHeading, one, type Search } from "../heading";

export const metadata: Metadata = { title: "Join ThelmaSays" };
export const dynamic = "force-dynamic";

type Preview = { email: string; role_name: string; unit_names: string[] | null; state: string; expires_at: Date };

function Dead({ title, lead }: { title: string; lead: string }) {
  return (
    <>
      <AuthHeading title={title} lead={lead} />
      <Link href="/admin/sign-in" className="font-semibold text-burgundy-700 underline underline-offset-4">
        Go to sign in
      </Link>
    </>
  );
}

/** FND-ID-04: staff join only through an invitation link that expires after 72 hours. */
export default async function InvitePage({ searchParams }: { searchParams: Promise<Search> }) {
  const token = one((await searchParams).token);
  if (!authConfigured() || !databaseConfigured()) {
    return (
      <>
        <NotConnectedNotice />
        <AuthHeading title="Join ThelmaSays" lead="Invitations open once accounts are connected." />
      </>
    );
  }
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(token)) {
    return <Dead title="This invitation link is not complete" lead="Open the link again from your invitation email, or ask for a new invitation." />;
  }
  const invite = await withTx({ kind: "anon" }, async (tx) => {
    const { rows } = await tx.query<Preview>("select * from core.fn_invite_preview($1)", [createHash("sha256").update(token).digest()]);
    return rows[0];
  });
  if (!invite) return <Dead title="We could not find this invitation" lead="Ask the person who invited you to send a new one." />;
  if (invite.state === "used") return <Dead title="You have already joined" lead="Sign in with the email this invitation was sent to." />;
  if (invite.state !== "valid") return <Dead title="This invitation has expired" lead="Invitations last 72 hours. Ask the person who invited you to send a new one." />;

  const where = invite.unit_names?.length ? invite.unit_names.join(", ") : "every business";
  const actor = await getActor();
  const lead = (
    <>
      You are invited as <strong className="font-semibold text-grey-950">{invite.role_name}</strong> for {where}. This invitation works until{" "}
      {formatDate(invite.expires_at)}, {formatTime(invite.expires_at)}.
    </>
  );

  if (actor.kind === "user") {
    const matches = actor.email?.toLowerCase() === invite.email;
    return (
      <>
        <AuthHeading title="Join ThelmaSays" lead={lead} />
        {matches ? (
          <AcceptInviteForm token={token} />
        ) : (
          <p role="alert" className="rounded-input bg-warning-50 px-4 py-3 text-small text-warning-700">
            You are signed in as {actor.email}, but this invitation is for {invite.email}. Sign out, then open the link again.
          </p>
        )}
      </>
    );
  }
  return (
    <>
      <AuthHeading title="Join ThelmaSays" lead={lead} />
      <InviteSignUpForm token={token} email={invite.email} />
    </>
  );
}
