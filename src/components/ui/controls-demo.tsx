"use client";

import { useState } from "react";
import { Field } from "./field";
import { Select } from "./select";
import { DatePicker, DateTimePicker } from "./date-picker";
import { Checkbox, NumberStepper, SearchInput } from "./controls";
import { lagosDate } from "@/lib/time";

/** Living examples of the custom controls for /design. Nothing here is native browser chrome. */
export function ControlsDemo() {
  const [unit, setUnit] = useState("all");
  const [date, setDate] = useState("");
  const [at, setAt] = useState("");
  const [rooms, setRooms] = useState(3);
  const [agree, setAgree] = useState(false);
  const [q, setQ] = useState("");
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Field id="c-unit" label="Business unit">
        <Select
          id="c-unit"
          value={unit}
          onChange={setUnit}
          options={[
            { value: "all", label: "All units" },
            { value: "crystal-clean", label: "Crystal Clean", description: "Cleaning in Calabar" },
            { value: "coaching", label: "Coaching" },
            { value: "speaking", label: "Speaking" },
            { value: "compere", label: "Compere" },
            { value: "productions", label: "Productions" },
          ]}
        />
      </Field>
      <Field id="c-date" label="Preferred date" hint="Past days cannot be chosen.">
        <DatePicker id="c-date" value={date} onChange={setDate} min={lagosDate()} aria-describedby="c-date-hint" />
      </Field>
      <Field id="c-at" label="Publish on" hint="Lagos time, in 15 minute steps.">
        <DateTimePicker id="c-at" value={at} onChange={setAt} futureOnly aria-describedby="c-at-hint" />
      </Field>
      <Field id="c-rooms" label="Number of rooms">
        <NumberStepper id="c-rooms" value={rooms} onChange={setRooms} min={1} max={40} />
      </Field>
      <SearchInput id="c-q" label="Search media" placeholder="Search titles" value={q} onChange={setQ} />
      <Checkbox id="c-agree" checked={agree} onChange={setAgree}>
        <span className="text-small text-grey-700">Contact me about this request.</span>
      </Checkbox>
    </div>
  );
}
