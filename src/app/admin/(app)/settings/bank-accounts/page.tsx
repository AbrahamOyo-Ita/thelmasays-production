import type { Metadata } from "next";
import Link from "next/link";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { BankAccountForm } from "@/components/admin/finance/forms";
import { StatusBadge } from "@/components/ui/labels";
import { listBankAccounts } from "@/domain/fin/bank-transfers";
import { toggleBankAccountAction } from "@/app/admin/(app)/finance/actions";
import { requireStaff } from "@/lib/auth/staff";

export const metadata: Metadata = { title: "Bank accounts" };
export const dynamic = "force-dynamic";

export default async function BankAccountsPage() {
  const session = await requireStaff();
  if (session.mode === "unavailable") return null;
  const data = session.mode === "live" ? await listBankAccounts(session.actor) : null;
  const canAdd = data && (data.canAddShared || data.units.length > 0);

  return (
    <div className="mx-auto w-full max-w-3xl pt-3 pb-6 md:pt-5">
      <Link href="/admin/settings" className="inline-flex min-h-11 items-center gap-2 text-small font-semibold text-burgundy-700">
        <span aria-hidden="true">←</span> Settings
      </Link>
      <h1 className="mt-1 font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2rem]">Bank accounts</h1>
      <p className="mt-1 text-small text-grey-500">Customers see these on their pay links. A business with its own account shows only that one.</p>

      {!data ? (
        <Panel className="mt-6">
          <p className="text-grey-700">Bank accounts open once sign-in and the database are connected.</p>
        </Panel>
      ) : (
        <>
          <Panel className="mt-6" aria-labelledby="accounts-title">
            <PanelTitle id="accounts-title">Accounts</PanelTitle>
            {data.accounts.length ? (
              <ul className="mt-3 divide-y divide-grey-100">
                {data.accounts.map((a) => (
                  <li key={a.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="text-small">
                      <p className="tabular font-semibold">
                        {a.account_number} · {a.bank_name}
                      </p>
                      <p className="text-grey-500">
                        {a.account_name} · {a.unit_name ?? "Every business"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={a.is_active ? "success" : "neutral"}>{a.is_active ? "Shown to customers" : "Hidden"}</StatusBadge>
                      {canAdd && (
                        <form action={toggleBankAccountAction}>
                          {(["id", "bank", "name", "number"] as const).map((k) => (
                            <input key={k} type="hidden" name={k} value={{ id: a.id, bank: a.bank_name, name: a.account_name, number: a.account_number }[k]} />
                          ))}
                          <input type="hidden" name="unit" value={a.unit_id ?? ""} />
                          <input type="hidden" name="active" value={String(!a.is_active)} />
                          <button type="submit" className="min-h-11 rounded-pill px-3 text-small font-semibold text-burgundy-700 hover:bg-pink-50">
                            {a.is_active ? "Hide" : "Show"}
                          </button>
                        </form>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-small text-grey-500">No bank accounts yet. Until you add one, pay links tell customers to message you on WhatsApp.</p>
            )}
          </Panel>
          {canAdd && (
            <Panel className="mt-5" aria-labelledby="add-title">
              <PanelTitle id="add-title" sub="Check the number twice: customers copy it straight into their bank app.">
                Add an account
              </PanelTitle>
              <div className="mt-4">
                <BankAccountForm units={data.units} canAddShared={data.canAddShared} />
              </div>
            </Panel>
          )}
        </>
      )}
    </div>
  );
}
