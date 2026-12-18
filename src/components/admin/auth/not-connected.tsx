import Link from "next/link";

/** Shown above the forms until the Supabase project is connected (OPEN-QUESTIONS Q2). */
export function NotConnectedNotice() {
  return (
    <div className="mb-6 rounded-card bg-info-50 p-4 text-small text-info-700">
      <p className="font-semibold">Sign-in is not switched on yet</p>
      <p className="mt-1">
        This screen is ready. Until accounts are connected, the admin runs on demo data.{" "}
        <Link href="/admin" className="font-semibold underline underline-offset-4">
          Open the demo admin
        </Link>
      </p>
    </div>
  );
}
