import type { Metadata } from "next";
import Link from "next/link";
import { DeviceSetup } from "@/components/admin/device-setup";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { PushChoice, QuietHoursForm, RemoveDevice } from "@/components/admin/inbox/settings-forms";
import { DemoLabel } from "@/components/ui/labels";
import { CATEGORY_LABELS, getNotificationSettings, type NotificationSettings } from "@/domain/ntf/inbox";
import { requireStaff } from "@/lib/auth/staff";
import { formatDate } from "@/lib/time";

export const metadata: Metadata = { title: "Notifications" };
export const dynamic = "force-dynamic";

const DEMO: NotificationSettings = {
  quietStart: "22:00",
  quietEnd: "07:00",
  highInQuiet: false,
  digest: true,
  categories: Object.entries(CATEGORY_LABELS).map(([key, label]) => ({ key, label, enabled: null })),
  units: [{ id: "demo-cc", name: "Crystal Clean", enabled: null }, { id: "demo-co", name: "Coaching", enabled: null }],
  devices: [],
};

/** NTF-005, NTF-010, ADM-003: quiet hours, push per kind and per business, devices. */
export default async function NotificationSettingsPage() {
  const session = await requireStaff();
  if (session.mode === "unavailable") return null;
  const demo = session.mode === "demo";
  const s = demo ? DEMO : await getNotificationSettings(session.actor);

  return (
    <div className="mx-auto w-full max-w-3xl pt-3 pb-6 md:pt-5">
      <p className="text-small"><Link href="/admin/settings" className="text-grey-500 hover:text-burgundy-700">Settings</Link></p>
      <header className="mt-1 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2rem]">Notifications</h1>
          <p className="mt-1 text-small text-grey-500">Your phone buzzes only for what needs you. Everything else waits in the inbox.</p>
        </div>
        {demo && <DemoLabel />}
      </header>

      <div className="mt-6 flex flex-col gap-5">
        <DeviceSetup />

        <Panel aria-labelledby="quiet-title">
          <PanelTitle id="quiet-title" sub="Normal alerts wait until morning. Lagos time.">Quiet hours</PanelTitle>
          <div className="mt-4">
            <QuietHoursForm quietStart={s.quietStart} quietEnd={s.quietEnd} highInQuiet={s.highInQuiet} digest={s.digest} disabled={demo} />
          </div>
        </Panel>

        <Panel aria-labelledby="kinds-title">
          <PanelTitle id="kinds-title" sub="Default: Critical and High push, Normal stays in the inbox.">What reaches your phone</PanelTitle>
          <div className="mt-2 divide-y divide-grey-200">
            {s.categories.map((c) => (
              <PushChoice key={c.key} id={`cat-${c.key}`} label={c.label} scope={{ unitId: null, category: c.key }} value={c.enabled} defaultLabel="Default" disabled={demo} />
            ))}
          </div>
        </Panel>

        {s.units.length > 0 && (
          <Panel aria-labelledby="units-title">
            <PanelTitle id="units-title" sub="Mute a business to keep its alerts in the inbox. Critical alerts still come through.">Per business</PanelTitle>
            <div className="mt-2 divide-y divide-grey-200">
              {s.units.map((u) => (
                <PushChoice key={u.id} id={`unit-${u.id}`} label={u.name} scope={{ unitId: u.id, category: null }} value={u.enabled} defaultLabel="Follow the kinds above" disabled={demo} />
              ))}
            </div>
          </Panel>
        )}

        <Panel aria-labelledby="devices-title">
          <PanelTitle id="devices-title" sub="Phones and computers that receive your alerts.">Your devices</PanelTitle>
          {s.devices.length ? (
            <ul className="mt-3 divide-y divide-grey-200">
              {s.devices.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-semibold">{d.label}</p>
                    <p className="text-micro text-grey-500">
                      Added {formatDate(d.createdAt)}
                      {d.lastSuccessAt ? ` · Last alert ${formatDate(d.lastSuccessAt)}` : " · No alerts yet"}
                    </p>
                  </div>
                  <RemoveDevice id={d.id} label={d.label} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-small text-grey-500">No devices yet. Tap Enable notifications above on each phone you use.</p>
          )}
        </Panel>
      </div>
    </div>
  );
}
