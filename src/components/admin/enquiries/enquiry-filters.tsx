"use client";

import { useRef } from "react";
import { Input } from "@/components/ui/field";
import { buttonClass } from "@/components/ui/button";

/** Plain GET form: works without JavaScript; with it, selects and toggles apply as soon as they change. */
export function EnquiryFilters({
  view,
  q,
  unit,
  overdue,
  mine,
  units,
}: {
  view: string;
  q: string;
  unit: string;
  overdue: boolean;
  mine: boolean;
  units: { slug: string; name: string }[];
}) {
  const form = useRef<HTMLFormElement>(null);
  const submit = () => form.current?.requestSubmit();
  return (
    <form ref={form} method="get" action="/admin/enquiries" role="search" aria-label="Filter enquiries" className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center">
      <input type="hidden" name="view" value={view} />
      <div className="flex gap-2 md:w-80">
        <label htmlFor="enq-q" className="sr-only">
          Search by reference or name
        </label>
        <Input id="enq-q" name="q" type="search" defaultValue={q} placeholder="Reference or name" autoComplete="off" className="min-h-11 rounded-pill!" />
        <button type="submit" className={buttonClass("secondary", "md", "shrink-0 rounded-pill!")}>
          Search
        </button>
      </div>
      <label className="relative">
        <span className="sr-only">Business</span>
        <select name="unit" defaultValue={unit} onChange={submit} className="min-h-11 w-full appearance-none rounded-pill bg-grey-100 py-2 pr-9 pl-4 text-small font-semibold text-grey-950 md:w-auto">
          <option value="">All businesses</option>
          {units.map((u) => (
            <option key={u.slug} value={u.slug}>
              {u.name}
            </option>
          ))}
        </select>
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2">
          <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </label>
      <div className="flex gap-2">
        <Toggle name="overdue" label="Overdue only" checked={overdue} onChange={submit} />
        <Toggle name="mine" label="Assigned to me" checked={mine} onChange={submit} />
      </div>
    </form>
  );
}

function Toggle({ name, label, checked, onChange }: { name: string; label: string; checked: boolean; onChange: () => void }) {
  return (
    <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-pill bg-grey-100 px-4 text-small font-semibold has-[:checked]:bg-burgundy-700 has-[:checked]:text-white has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-burgundy-700">
      <input type="checkbox" name={name} value="1" defaultChecked={checked} onChange={onChange} className="sr-only" />
      {label}
    </label>
  );
}
