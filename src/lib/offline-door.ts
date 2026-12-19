/**
 * D-043 offline door: the phone keeps the event's ticket hashes and decides alone when there is no signal.
 * Pure state and decisions here (unit-tested); the scanner owns storage and network.
 */
export type DoorEntry = { ticketId: string; tokenHash: string; firstName: string; ticketType: string; status: "reserved" | "valid" | "used" | "cancelled" | "refunded"; usedAt: string | null };
export type QueuedScan = { ticketId: string; scannedAt: string };
export type DoorState = { at: string | null; entries: Record<string, DoorEntry>; queue: QueuedScan[]; clashes: number };

export const emptyDoor = (): DoorState => ({ at: null, entries: {}, queue: [], clashes: 0 });

/** Merge a manifest (full or delta). A ticket this phone admitted and has not synced stays admitted. */
export function mergeManifest(state: DoorState, entries: DoorEntry[], at: string): DoorState {
  const next = { ...state.entries };
  const waiting = new Set(state.queue.map((q) => q.ticketId));
  for (const e of entries) {
    const mine = next[e.tokenHash];
    next[e.tokenHash] = mine && waiting.has(e.ticketId) && e.status === "valid" ? mine : e;
  }
  return { ...state, entries: next, at };
}

export type LocalResult = { result: "admitted" | "already_used" | "not_valid"; firstName?: string; ticketType?: string; usedAt?: string };

/** Decide without the server and record the admission for later sync. */
export function admitLocally(state: DoorState, tokenHash: string, now: Date): { state: DoorState; outcome: LocalResult } {
  const e = state.entries[tokenHash];
  if (!e || (e.status !== "valid" && e.status !== "used")) return { state, outcome: { result: "not_valid" } };
  if (e.status === "used") return { state, outcome: { result: "already_used", firstName: e.firstName, ticketType: e.ticketType, usedAt: e.usedAt ?? now.toISOString() } };
  const at = now.toISOString();
  return {
    state: { ...state, entries: { ...state.entries, [tokenHash]: { ...e, status: "used", usedAt: at } }, queue: [...state.queue, { ticketId: e.ticketId, scannedAt: at }] },
    outcome: { result: "admitted", firstName: e.firstName, ticketType: e.ticketType, usedAt: at },
  };
}

/** After the server admitted a ticket online, remember it so an offline rescan says already used. */
export function markUsed(state: DoorState, tokenHash: string, usedAt: string): DoorState {
  const e = state.entries[tokenHash];
  return e ? { ...state, entries: { ...state.entries, [tokenHash]: { ...e, status: "used", usedAt } } } : state;
}

/** Apply sync results: drop settled scans; count admissions another phone had already made. */
export function applySync(state: DoorState, sent: QueuedScan[], results: { ticketId: string; result: string }[]): DoorState {
  const done = new Set(results.map((r) => r.ticketId));
  const clashes = results.filter((r) => r.result === "already_used").length;
  const sentIds = new Set(sent.map((s) => s.ticketId));
  return { ...state, queue: state.queue.filter((q) => !(sentIds.has(q.ticketId) && done.has(q.ticketId))), clashes: state.clashes + clashes };
}

export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
