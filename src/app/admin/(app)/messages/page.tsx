import type { Metadata } from "next";

export const metadata: Metadata = { title: "Messages" };

/** Desktop only: the right-hand pane before a chat is chosen. Phones show just the list. */
export default function MessagesIndex() {
  return (
    <div className="hidden h-full flex-col items-center justify-center rounded-panel bg-white p-10 text-center shadow-panel lg:flex">
      <span aria-hidden="true" className="grid size-16 place-items-center rounded-full bg-pink-50 text-burgundy-700">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M20 11.6a8 8 0 0 1-11.7 7.1L4 20l1.3-4A8 8 0 1 1 20 11.6zM8.5 10.5h7M8.5 13.5h4.5" /></svg>
      </span>
      <h2 className="mt-5 font-sans text-[1.25rem] font-semibold">Choose a chat</h2>
      <p className="mt-1 max-w-sm text-small text-grey-500">Reply with text, photos, documents or a voice note. The customer sees it straight away, and gets an email if they have left the page.</p>
    </div>
  );
}
