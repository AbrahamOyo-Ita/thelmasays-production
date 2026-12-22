import { ButtonLink } from "@/components/ui/button";
import { DomainError, fromDatabaseError } from "@/lib/db/errors";

/** Render a server load, or a calm explanation when it cannot run (not signed in, no access, no database). */
export async function guard<T>(load: () => Promise<T>): Promise<{ ok: true; data: T } | { ok: false; view: React.ReactNode }> {
  try {
    return { ok: true, data: await load() };
  } catch (error) {
    const e = error instanceof DomainError ? error : fromDatabaseError(error);
    if (e.code === "NOT_FOUND") throw error;
    if (e.code === "INTERNAL") console.error("[content]", error);
    return { ok: false, view: <AccessState code={e.code} /> };
  }
}

function AccessState({ code }: { code: string }) {
  const copy =
    code === "UNAUTHENTICATED"
      ? { title: "Sign in to edit the site", body: "Content editing needs a signed-in staff account.", cta: { href: "/admin", label: "Back to Today" } }
      : code === "FORBIDDEN"
        ? { title: "You do not have content access", body: "Ask the owner to give your account the Content editor or Publisher role.", cta: { href: "/admin", label: "Back to Today" } }
        : !process.env.DATABASE_URL
          ? { title: "Content editing is not connected yet", body: "The site is showing its built-in content. Connect the database to start editing.", cta: { href: "/admin", label: "Back to Today" } }
          : { title: "Content could not load", body: "Something went wrong on our side. Refresh the page. If it keeps happening, tell your developer.", cta: { href: "/admin/content", label: "Try again" } };
  return (
    <div className="mx-auto max-w-xl px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-10 md:px-8 md:pt-8">
      <h1 className="font-display text-[2rem] leading-tight tracking-[-0.02em]">Content</h1>
      <div className="mt-8 rounded-card bg-porcelain p-8 text-center">
        <p className="font-semibold">{copy.title}</p>
        <p className="mt-2 text-small text-grey-700">{copy.body}</p>
        <ButtonLink href={copy.cta.href} variant="secondary" className="mt-6">
          {copy.cta.label}
        </ButtonLink>
      </div>
    </div>
  );
}
