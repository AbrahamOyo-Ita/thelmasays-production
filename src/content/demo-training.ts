import type { PublicCohort } from "@/domain/ops/training";

/** D-033: preview only, labelled "Demo content" on screen. Fees are placeholders, not real prices. */
export const demoCohorts: PublicCohort[] = [
  {
    cohortId: "00000000-0000-4000-8000-00000000d001", programmeSlug: "demo-programme", programmeTitle: "Demo programme title",
    programmeSummary: "A short description of what participants learn appears here once Thelma adds the programme.", cohortName: "Demo cohort",
    startsOn: "2027-01-16", endsOn: "2027-02-20", schedule: "Saturdays, 10:00 AM to 1:00 PM", location: "Calabar", feeKobo: "6000000",
    currency: "NGN", seatsLeft: 4, closesAt: null,
  },
  {
    cohortId: "00000000-0000-4000-8000-00000000d002", programmeSlug: "demo-taster", programmeTitle: "Demo free taster",
    programmeSummary: "Free sessions confirm at once, no payment needed.", cohortName: "Demo taster", startsOn: "2027-01-09", endsOn: "2027-01-09",
    schedule: "One evening, 6:00 PM", location: "Online", feeKobo: "0", currency: "NGN", seatsLeft: 0, closesAt: null,
  },
];

/** TRN-006 preview: the one number the verify page answers before the database is connected. */
export const DEMO_CERTIFICATE = "TC-DEMOA-DEMOB";
