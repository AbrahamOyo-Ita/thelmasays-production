import type { PublicVacancy } from "@/domain/rec/recruitment";

/** Demo content (D-007): fictional roles shown only with no database connected. Applying stores nothing. */
const at = (iso: string) => new Date(iso);
export const demoVacancies: PublicVacancy[] = [
  {
    id: "00000000-0000-4000-8000-00000000f001", slug: "demo-store-supervisor", title: "Store supervisor", location: "Calabar", workMode: "on_site", employmentType: "full_time",
    salaryMinKobo: null, salaryMaxKobo: null, salaryPeriod: "month", currency: "NGN", employer: null, open: true,
    summary: "Demo content. Lead a small retail team, open and close the store, and keep stock counts right.",
    description: "This is demo content. It shows how a vacancy reads on the site.\n\n## What you will do\n\n- Open and close the store\n- Lead a team of four\n- Count stock weekly and report gaps\n\n## What you bring\n\n- Two years in retail\n- Calm with customers and numbers",
    publishedAt: at("2026-12-10T09:00:00+01:00"), closesAt: null, updatedAt: at("2026-12-10T09:00:00+01:00"),
  },
  {
    id: "00000000-0000-4000-8000-00000000f002", slug: "demo-events-assistant", title: "Events assistant", location: "Calabar", workMode: "hybrid", employmentType: "contract",
    salaryMinKobo: null, salaryMaxKobo: null, salaryPeriod: "month", currency: "NGN", employer: null, open: true,
    summary: "Demo content. Help plan and run conferences: suppliers, run sheets and the door on the day.",
    description: "This is demo content. It shows how a vacancy reads on the site.\n\n## What you will do\n\n- Keep supplier lists and run sheets current\n- Run registration on event days\n\n## What you bring\n\n- Organised, with a phone that stays charged",
    publishedAt: at("2026-12-08T09:00:00+01:00"), closesAt: null, updatedAt: at("2026-12-08T09:00:00+01:00"),
  },
];
