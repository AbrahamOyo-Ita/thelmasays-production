import { cookies } from "next/headers";
import Link from "@/components/ui/link";
import { Wordmark } from "@/components/public/wordmark";
import { ButtonLink } from "@/components/ui/button";
import { DemoLabel } from "@/components/ui/labels";
import { VisitorChat } from "@/components/chat/visitor-chat";
import { CHAT_COOKIE, chatMode, guestThread } from "@/domain/crm/messages";
import { topicLabel } from "@/domain/crm/chat-types";
import { site, whatsappLink } from "@/lib/site";

export const dynamic = "force-dynamic";

/** D-078: the visitor's private chat with the team. The httpOnly cookie set on the contact page says which one. */
export default async function ChatPage() {
  const thread = await guestThread((await cookies()).get(CHAT_COOKIE)?.value).catch(() => null);

  if (!thread) {
    return (
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-6 py-16 text-center">
        <Link href="/" aria-label="ThelmaSays home" className="mx-auto mb-10 inline-block rounded-pill"><Wordmark /></Link>
        <h1 className="text-h3 font-semibold">No chat is open on this device</h1>
        <p className="mt-3 text-grey-700">Chats stay on the phone or computer you started them on. If we replied by email, open the link in that email. Or start a new chat: it takes a minute.</p>
        <div className="mt-8 flex flex-col items-center gap-3">
          <ButtonLink href="/contact" size="lg" arrow>Start a chat</ButtonLink>
          <a href={whatsappLink("Hello ThelmaSays.")} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-pill px-4 text-small font-semibold text-burgundy-700 hover:bg-pink-50">Or message us on WhatsApp</a>
        </div>
      </div>
    );
  }

  return (
    <>
      <header className="flex items-center gap-3 border-b border-grey-200 bg-white/90 px-3 py-2 backdrop-blur sm:px-5">
        <Link href="/" aria-label="Back to the ThelmaSays site" className="grid size-11 shrink-0 place-items-center rounded-full text-grey-700 hover:bg-grey-100 hover:text-burgundy-700">
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M15 5l-7 7 7 7" /></svg>
        </Link>
        <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-burgundy-900 font-serif text-[1.5rem] text-pink-300 italic">t</span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-ui font-semibold">{thread.unit === "ThelmaSays" ? site.name : `${thread.unit}, ThelmaSays`}</h1>
          <p className="truncate text-micro text-grey-500">{topicLabel(thread.topic)} · {thread.reference} · A person replies here</p>
        </div>
        {chatMode() === "demo" && <DemoLabel />}
      </header>
      <VisitorChat thread={thread} />
    </>
  );
}
