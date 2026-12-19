import "server-only";
import { withTx, type Actor } from "@/lib/db/server";

export type CleaningSettings = {
  canEdit: boolean;
  areas: { id: string; city: string; area: string; active: boolean }[];
  services: { service_key: string; name: string; deposit_mode: "none" | "percentage" | "fixed"; deposit_percent: number; deposit_fixed_kobo: string | null; quote_valid_days: number }[];
  catalogue: { id: string; kind: "service" | "extra" | "transport"; name: string; unit_price_kobo: string | null; active: boolean }[];
  cancellationPolicy: { cutoff_hours: number | null; refund_percent: number | null } | null;
};

export async function getCleaningSettings(actor: Actor): Promise<CleaningSettings> {
  return withTx(actor, async (tx) => {
    const access = await tx.query<{ allowed: boolean }>(
      "select core.auth_has_permission('quote.write', (select id from core.business_units where slug = 'crystal-clean')) as allowed",
    );
    if (!access.rows[0]?.allowed) return { canEdit: false, areas: [], services: [], catalogue: [], cancellationPolicy: null };
    const areas = await tx.query<CleaningSettings["areas"][number]>(
      "select id, city, area, active from ops.service_areas where business_unit_id = (select id from core.business_units where slug = 'crystal-clean') order by city, area",
    );
    const services = await tx.query<CleaningSettings["services"][number]>(
      "select service_key, name, deposit_mode, deposit_percent, deposit_fixed_kobo, quote_valid_days from ops.cleaning_services where business_unit_id = (select id from core.business_units where slug = 'crystal-clean') order by name",
    );
    const catalogue = await tx.query<CleaningSettings["catalogue"][number]>(
      "select id, kind, name, unit_price_kobo, active from ops.cleaning_catalogue where business_unit_id = (select id from core.business_units where slug = 'crystal-clean') order by kind, name",
    );
    const policy = await tx.query<{ cutoff_hours: number | null; refund_percent: number | null }>(
      "select cutoff_hours, refund_percent from ops.cancellation_policies where business_unit_id = (select id from core.business_units where slug = 'crystal-clean')",
    );
    return { canEdit: true, areas: areas.rows, services: services.rows, catalogue: catalogue.rows, cancellationPolicy: policy.rows[0] ?? null };
  });
}
