import type { Metadata } from "next";
import { signOutAction } from "../../actions";
import { AuthHeading } from "../../heading";

export const metadata: Metadata = { title: "No staff access" };

export default function NoAccessPage() {
  return (
    <>
      <AuthHeading
        title="This account has no staff access"
        lead="Staff join by invitation. If you were invited, open the link in your invitation email. If you think this is a mistake, ask Thelma or the technical admin."
      />
      <form action={signOutAction}>
        <button type="submit" className="min-h-11 font-semibold text-burgundy-700 underline underline-offset-4">
          Sign out
        </button>
      </form>
    </>
  );
}
