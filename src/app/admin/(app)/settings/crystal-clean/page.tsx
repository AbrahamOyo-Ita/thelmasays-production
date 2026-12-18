import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth/staff";
import { getCleaningSettings } from "@/domain/ops/cleaning-settings";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { DemoLabel } from "@/components/ui/labels";
import { AreaForm, CatalogueForm, ServiceRuleForm, CancellationPolicyForm } from "@/components/admin/cleaning/settings-forms";

export const metadata: Metadata = { title: "Crystal Clean settings" };
export const dynamic = "force-dynamic";

export default async function CleaningSettingsPage() {
  const session = await requireStaff();
  const settings = session.mode === "live" ? await getCleaningSettings(session.actor) : null;
  return (
    <div className="pt-3 pb-6 md:pt-5">
      <Link href="/admin/settings" className="text-small font-semibold text-burgundy-700">← Settings</Link>
      <div className="mt-4 flex items-center gap-3"><h1 className="font-display text-[1.75rem] md:text-[2rem]">Crystal Clean settings</h1>{!settings && <DemoLabel />}</div>
      <p className="mt-1 text-small text-grey-500">Service areas, quote items and deposit rules.</p>
      {!settings && <Panel className="mt-6"><p>Connect the database to edit these settings.</p></Panel>}
      {settings && !settings.canEdit && <Panel className="mt-6"><p>You do not have access to these settings.</p></Panel>}
      {settings?.canEdit && <div className="mt-6 grid gap-5">
        <Panel><PanelTitle sub="Only active areas appear on the public request form.">Service areas</PanelTitle>
          <div className="mt-4 grid gap-3">{settings.areas.map((area) => <AreaForm key={area.id} area={area} />)}<AreaForm /></div>
        </Panel>
        <Panel><PanelTitle sub="The default is 50%. Prices are entered on quotes.">Deposit and validity</PanelTitle>
          <div className="mt-4 grid gap-3">{settings.services.map((s) => <ServiceRuleForm key={s.service_key} service={s} />)}</div>
        </Panel>
        <Panel><PanelTitle sub="No prices were seeded. Add only prices Thelma has approved.">Quote catalogue</PanelTitle>
          <div className="mt-4 grid gap-3">{settings.catalogue.map((i) => <CatalogueForm key={i.id} item={i} />)}<CatalogueForm /></div>
        </Panel>
        <Panel><PanelTitle sub="Set Thelma’s approved terms before approving paid cancellations.">Cancellation policy</PanelTitle><CancellationPolicyForm policy={settings.cancellationPolicy} /></Panel>
      </div>}
    </div>
  );
}
