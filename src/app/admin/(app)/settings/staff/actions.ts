"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "@/lib/zod";
import { getStaffSession } from "@/lib/auth/staff";
import { DomainError, fromDatabaseError } from "@/lib/db/errors";
import { sendEmail } from "@/lib/email";
import { inviteStaff, removeAccess, resendInvite, revokeInvite } from "@/domain/core/staff-invites";

export type InviteState = { ok: boolean; message: string; fields?: Record<string, string>; at: number } | null;

const done = (message: string): InviteState => ({ ok: true, message, at: Date.now() });
const fail = (message: string, fields?: Record<string, string>): InviteState => ({ ok: false, message, fields, at: Date.now() });

async function liveActor() {
  const session = await getStaffSession();
  if (session.mode !== "live") throw new DomainError("UNAUTHENTICATED", "Sign in with a staff account to manage staff.");
  return session.actor;
}

/** Links must point at the site the inviter is using (staging invites stay on staging). */
async function origin(): Promise<string> {
  const h = await headers();
  return h.get("origin") ?? process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
}

async function run(fn: () => Promise<string>): Promise<InviteState> {
  try {
    const message = await fn();
    revalidatePath("/admin/settings/staff");
    return done(message);
  } catch (error) {
    return fail(fromDatabaseError(error).message);
  }
}

const inviteInput = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Enter their email address, like name@example.com.")),
  role: z.string().regex(/^[a-z_]+$/, "Choose a role."),
  unit: z.union([z.uuid(), z.literal("all")], { message: "Choose a business." }),
});

export async function sendStaffInvite(_: InviteState, form: FormData): Promise<InviteState> {
  const parsed = inviteInput.safeParse({ email: form.get("email"), role: form.get("role") ?? "", unit: form.get("unit") ?? "" });
  if (!parsed.success) {
    return fail("Check the highlighted fields.", Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
  }
  const { email, role, unit } = parsed.data;
  return run(async () => {
    const r = await inviteStaff(await liveActor(), { email, roleKey: role, unitIds: unit === "all" ? null : [unit] }, { sendEmail, origin: await origin() });
    return `Invitation sent to ${r.email}. The link works for 72 hours.`;
  });
}

const id = z.uuid();

export async function resendInviteAction(_: InviteState, form: FormData): Promise<InviteState> {
  const parsed = id.safeParse(form.get("id"));
  if (!parsed.success) return fail("Invitation not found.");
  return run(async () => {
    const r = await resendInvite(await liveActor(), parsed.data, { sendEmail, origin: await origin() });
    return `New link sent to ${r.email}. The old link no longer works.`;
  });
}

export async function revokeInviteAction(_: InviteState, form: FormData): Promise<InviteState> {
  const parsed = id.safeParse(form.get("id"));
  if (!parsed.success) return fail("Invitation not found.");
  return run(async () => {
    await revokeInvite(await liveActor(), parsed.data);
    return "Invitation cancelled. The link no longer works.";
  });
}

export async function removeAccessAction(_: InviteState, form: FormData): Promise<InviteState> {
  const parsed = id.safeParse(form.get("id"));
  if (!parsed.success) return fail("That access was already removed.");
  return run(async () => {
    await removeAccess(await liveActor(), parsed.data);
    return "Access removed. It stops working on their next click.";
  });
}
