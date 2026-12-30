"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { startChatAction } from "@/app/(public)/contact/actions";
import { CHAT_TOPICS, enquirySubject, enquiryText, type EnquiryDraft } from "@/domain/crm/chat-types";
import { inputClass } from "@/components/ui/field-styles";
import { buttonClass } from "@/components/ui/button";
import { mailtoLink, whatsappLink } from "@/lib/site";
import { cn } from "@/lib/cn";

const label = "text-small font-semibold text-grey-950";

function FieldError({ id, text }: { id: string; text?: string }) {
  return text ? <p id={id} className="text-small text-danger-700">{text}</p> : null;
}

/**
 * D-078: the contact page asks once. "Start the chat" opens a private chat with the team on this site; WhatsApp and
 * email are quieter options that carry the same details, prefilled, for people who would rather use their own app.
 */
export function ContactComposer() {
  const router = useRouter();
  const [d, setD] = useState<EnquiryDraft>({ topic: "", name: "", email: "", phone: "", message: "" });
  const [key] = useState(() => crypto.randomUUID());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [pending, start] = useTransition();

  // /contact?topic=crystal-clean preselects the business a visitor came from.
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("topic");
    if (!t || !CHAT_TOPICS.some((x) => x.key === t)) return;
    const frame = requestAnimationFrame(() => setD((v) => (v.topic ? v : { ...v, topic: t })));
    return () => cancelAnimationFrame(frame);
  }, []);

  const set = (k: keyof EnquiryDraft) => (e: { target: { value: string } }) => {
    setD((v) => ({ ...v, [k]: e.target.value }));
    if (errors[k]) setErrors(({ [k]: _gone, ...rest }) => rest);
  };

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const website = String(new FormData(e.currentTarget).get("website") ?? "");
    setFormError("");
    start(async () => {
      const r = await startChatAction({ ...d, idempotencyKey: key, website });
      if (r.ok) {
        router.push("/chat");
        return;
      }
      setErrors(r.fields);
      setFormError(r.message);
      const first = Object.keys(r.fields)[0];
      if (first) document.getElementById(`c-${first}`)?.focus();
    });
  };

  const draft = { ...d, topic: d.topic || "general" };
  const err = (k: string) => (errors[k] ? { "aria-invalid": true as const, "aria-describedby": `c-${k}-error` } : {});

  return (
    <form onSubmit={submit} noValidate className="relative min-w-0 rounded-panel bg-porcelain p-5 ring-1 ring-grey-200 md:p-8" aria-labelledby="composer-title">
      <h2 id="composer-title" className="text-h3 font-semibold">Message the team</h2>
      <p className="mt-2 max-w-[46ch] text-grey-700">A person reads every message and replies in a chat on this site, usually within one working day.</p>

      <fieldset className="mt-7 min-w-0" aria-describedby={errors.topic ? "c-topic-error" : undefined}>
        <legend className={label}>What do you need help with?</legend>
        <div className="mt-3 flex flex-wrap gap-2" id="c-topic" tabIndex={-1}>
          {CHAT_TOPICS.map((t) => (
            <label key={t.key} className={cn(
              "relative inline-flex min-h-11 cursor-pointer items-center rounded-pill px-4 text-small font-medium ring-1 transition-[background-color,color,box-shadow] duration-[200ms]",
              "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-burgundy-700",
              d.topic === t.key ? "bg-burgundy-700 text-white ring-burgundy-700" : "bg-white text-grey-950 ring-grey-200 hover:ring-burgundy-700",
            )}>
              <input type="radio" name="topic" value={t.key} checked={d.topic === t.key} onChange={set("topic")} className="sr-only" />
              {t.label}
            </label>
          ))}
        </div>
        <FieldError id="c-topic-error" text={errors.topic} />
      </fieldset>

      <div className="mt-6 grid gap-5 md:grid-cols-2">
        <div className="flex flex-col gap-2 md:col-span-2">
          <label htmlFor="c-name" className={label}>Your name</label>
          <input id="c-name" autoComplete="name" value={d.name} onChange={set("name")} className={inputClass} {...err("name")} />
          <FieldError id="c-name-error" text={errors.name} />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="c-email" className={label}>Email</label>
          <input id="c-email" type="email" inputMode="email" autoComplete="email" value={d.email} onChange={set("email")} className={inputClass} {...err("email")} />
          <FieldError id="c-email-error" text={errors.email} />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="c-phone" className={label}>Phone or WhatsApp</label>
          <input id="c-phone" type="tel" inputMode="tel" autoComplete="tel" value={d.phone} onChange={set("phone")} className={inputClass} {...err("phone")} />
          <FieldError id="c-phone-error" text={errors.phone} />
        </div>
        <p className="-mt-2 text-small text-grey-500 md:col-span-2">Add at least one, so we can reach you if you leave the chat.</p>
        <div className="flex flex-col gap-2 md:col-span-2">
          <label htmlFor="c-message" className={label}>Your message</label>
          <textarea id="c-message" rows={4} value={d.message} onChange={set("message")} maxLength={4000}
            placeholder="Dates, place, numbers: anything that helps us answer in one go."
            className={cn(inputClass, "min-h-32 resize-y py-3")} {...err("message")} />
          <FieldError id="c-message-error" text={errors.message} />
        </div>
      </div>

      {/* Bots fill every field; people never see this one. */}
      <div aria-hidden="true" className="absolute -left-[9999px] size-px overflow-hidden">
        <label>Website <input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>

      {formError && <p role="alert" className="mt-5 rounded-card bg-danger-50 px-4 py-3 text-small text-danger-700">{formError}</p>}

      <div className="mt-7 flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
        <button type="submit" disabled={pending} className={buttonClass("primary", "lg", "w-full md:w-auto", true)}>
          <span>{pending ? "Opening your chat" : "Start the chat"}</span>
          <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-pink-300 text-burgundy-900">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 12a8.5 8.5 0 0 1-12.4 7.6L4 21l1.4-4.4A8.5 8.5 0 1 1 21 12Z" />
            </svg>
          </span>
        </button>
        <div className="text-small text-grey-700">
          <span className="block md:text-right">Prefer your own app? Send the same message on</span>
          <span className="mt-1 flex gap-1 md:justify-end">
            <a href={whatsappLink(enquiryText(draft))} target="_blank" rel="noopener noreferrer" data-cta="contact_whatsapp"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-pill px-3 font-semibold text-burgundy-700 hover:bg-pink-50">
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.5-3.9-4.7-4.1-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .5l-.3.5-.4.5c-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1.1c.2-.3.4-.2.7-.1l1.9.9c.3.1.5.2.5.3.1.2.1.7-.1 1.4Z" /></svg>
              WhatsApp
            </a>
            <a href={mailtoLink(enquirySubject(draft), enquiryText(draft))} data-cta="contact_email"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-pill px-3 font-semibold text-burgundy-700 hover:bg-pink-50">
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="m4 7 8 6 8-6" /></svg>
              Email
            </a>
          </span>
        </div>
      </div>
    </form>
  );
}
