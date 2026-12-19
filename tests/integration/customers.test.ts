import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { addCustomerNote, getCustomer, listCustomers } from "@/domain/crm/customers";
import type { UserActor } from "@/lib/auth/actor";
import { withTx } from "@/lib/db/server";
import { closeAdmin, createUser, userActor } from "./helpers";

afterAll(closeAdmin);

const actorOf = (u: { id: string; email: string }): UserActor => ({ ...(userActor(u, "aal1") as Extract<ReturnType<typeof userActor>, { kind: "user" }>), authenticatedAt: Date.now() });

async function intake(unit: string, name: string, email: string) {
  return withTx({ kind: "service" }, async (tx) => (await tx.query<{ customer_id: string; enquiry_id: string }>(
    "select customer_id, enquiry_id from crm.fn_intake_enquiry($1, 'general', 'web_form', $2, $3, null, '{}'::jsonb, '{}'::jsonb, $4)",
    [unit, name, email, randomUUID()])).rows[0]!);
}

describe("customers (FND-CRM-01..05)", () => {
  it("staff see customers of their business only, with unit-scoped notes", async () => {
    const tag = randomUUID().slice(0, 6);
    const cc = actorOf(await createUser("unit_manager", "crystal-clean", "CC manager"));
    const co = actorOf(await createUser("unit_manager", "coaching", "Coach"));
    const ada = await intake("crystal-clean", `Ada ${tag}`, `ada-${tag}@example.test`);
    const bisi = await intake("coaching", `Bisi ${tag}`, `bisi-${tag}@example.test`);

    const seen = (await listCustomers(cc, tag, 0)).rows.map((r) => r.name);
    expect(seen).toEqual([`Ada ${tag}`]);
    expect((await listCustomers(co, tag, 0)).rows.map((r) => r.name)).toEqual([`Bisi ${tag}`]);
    expect(await getCustomer(cc, bisi.customer_id)).toBeNull();

    const detail = (await getCustomer(cc, ada.customer_id))!;
    expect(detail.enquiries).toHaveLength(1);
    expect(detail.invoices).toBeNull();
    await addCustomerNote(cc, ada.customer_id, detail.noteUnits[0]!.id, "Prefers mornings.");
    expect((await getCustomer(cc, ada.customer_id))!.notes.map((n) => n.body)).toEqual(["Prefers mornings."]);
    await expect(addCustomerNote(co, ada.customer_id, detail.noteUnits[0]!.id, "x")).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
