"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { Chevron, Popover, triggerClass } from "./popover";

export type SelectOption = { value: string; label: string; description?: string; disabled?: boolean };

type Props = {
  id?: string;
  options: readonly SelectOption[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  /** Submitted with a form under this name. */
  name?: string;
  disabled?: boolean;
  className?: string;
  /** "field" matches text inputs; "pill" is the compact filter style. */
  variant?: "field" | "pill";
  "aria-invalid"?: boolean | "true" | "false";
  "aria-describedby"?: string;
  "aria-label"?: string;
};

/**
 * Custom dropdown (select-only combobox, WAI-ARIA APG). Focus stays on the trigger; the active option is
 * announced through aria-activedescendant. Keys: arrows, Home, End, Enter or Space to choose, Escape to close,
 * and typing jumps to the first option that starts with what you typed.
 */
export function Select({ id, options, value, defaultValue, onChange, placeholder = "Choose one", name, disabled, className, variant = "field", ...aria }: Props) {
  const autoId = useId();
  const triggerId = id ?? `${autoId}-trigger`;
  const listId = `${autoId}-list`;
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [inner, setInner] = useState(defaultValue ?? "");
  const current = value ?? inner;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const typed = useRef({ text: "", at: 0 });
  const selectedIndex = options.findIndex((o) => o.value === current);
  const selected = selectedIndex >= 0 ? options[selectedIndex] : undefined;

  const enabledFrom = useCallback(
    (start: number, step: 1 | -1) => {
      for (let i = start; i >= 0 && i < options.length; i += step) if (!options[i]!.disabled) return i;
      return -1;
    },
    [options],
  );

  function openList(at?: number) {
    if (disabled) return;
    setActive(at ?? (selectedIndex >= 0 ? selectedIndex : enabledFrom(0, 1)));
    setOpen(true);
  }

  const close = useCallback(() => setOpen(false), []);

  function choose(i: number) {
    const o = options[i];
    if (!o || o.disabled) return;
    if (value === undefined) setInner(o.value);
    if (o.value !== current) onChange?.(o.value);
    setOpen(false);
    trigger.current?.focus();
  }

  // Keep the active option in view.
  useEffect(() => {
    if (!open || active < 0) return;
    list.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  function onKeyDown(e: React.KeyboardEvent) {
    const k = e.key;
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(k)) {
        e.preventDefault();
        openList(k === "ArrowUp" && selectedIndex < 0 ? enabledFrom(options.length - 1, -1) : undefined);
        return;
      }
    } else {
      if (k === "Escape") {
        // Keep a surrounding dialog open: only the list closes.
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        return;
      }
      if (k === "Tab") return setOpen(false);
      const moves: Record<string, () => number> = {
        ArrowDown: () => enabledFrom(active + 1, 1),
        ArrowUp: () => enabledFrom(active - 1, -1),
        Home: () => enabledFrom(0, 1),
        End: () => enabledFrom(options.length - 1, -1),
        PageDown: () => enabledFrom(Math.min(options.length - 1, active + 8), -1),
        PageUp: () => enabledFrom(Math.max(0, active - 8), 1),
      };
      if (moves[k]) {
        e.preventDefault();
        const n = moves[k]!();
        if (n >= 0) setActive(n);
        return;
      }
      if (k === "Enter" || (k === " " && !typed.current.text)) {
        e.preventDefault();
        choose(active);
        return;
      }
    }
    // Type to jump.
    if (k.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const now = Date.now();
      typed.current = { text: now - typed.current.at > 600 ? k.toLowerCase() : typed.current.text + k.toLowerCase(), at: now };
      const q = typed.current.text;
      const from = open ? active : selectedIndex;
      const order = [...options.keys()].map((i) => (i + (q.length === 1 ? from + 1 : Math.max(from, 0)) + options.length) % options.length);
      const hit = order.find((i) => !options[i]!.disabled && options[i]!.label.toLowerCase().startsWith(q));
      if (hit !== undefined) {
        e.preventDefault();
        if (open) setActive(hit);
        else choose(hit);
      }
    }
  }

  const pill = variant === "pill";
  return (
    <>
      <button
        ref={trigger}
        id={triggerId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        aria-invalid={aria["aria-invalid"] === true || aria["aria-invalid"] === "true" ? true : undefined}
        aria-describedby={aria["aria-describedby"]}
        aria-label={aria["aria-label"]}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKeyDown}
        className={cn(
          pill
            ? "flex min-h-11 items-center gap-2 rounded-pill bg-grey-100 py-2 pr-3.5 pl-4 text-small font-semibold text-grey-950 transition-colors duration-[200ms] hover:bg-grey-200 focus-visible:outline-2 aria-expanded:bg-grey-200"
            : triggerClass,
          className,
        )}
      >
        <span className={cn("min-w-0 flex-1 truncate", !selected && "text-grey-500")}>{selected?.label ?? placeholder}</span>
        <Chevron open={open} />
      </button>
      {name && <input type="hidden" name={name} value={current} />}
      <Popover anchorRef={trigger} open={open} onClose={close} matchWidth={!pill} align={pill ? "end" : "start"}>
        <ul
          ref={list}
          id={listId}
          role="listbox"
          aria-labelledby={triggerId}
          tabIndex={-1}
          className={cn("max-h-72 overflow-y-auto overscroll-contain p-1.5", pill && "min-w-52")}
        >
          {options.map((o, i) => {
            const isSelected = o.value === current;
            return (
              <li
                key={o.value}
                id={`${listId}-${i}`}
                data-index={i}
                role="option"
                aria-selected={isSelected}
                aria-disabled={o.disabled || undefined}
                onPointerMove={() => !o.disabled && active !== i && setActive(i)}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => choose(i)}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center gap-3 rounded-input px-3 py-2 text-ui transition-colors duration-[200ms]",
                  i === active && "bg-pink-50",
                  isSelected && "font-semibold text-burgundy-700",
                  o.disabled && "cursor-not-allowed opacity-50",
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="block">{o.label}</span>
                  {o.description && <span className="block text-small font-normal text-grey-500">{o.description}</span>}
                </span>
                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" className={cn("shrink-0", isSelected ? "opacity-100" : "opacity-0")}>
                  <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </li>
            );
          })}
        </ul>
      </Popover>
    </>
  );
}
