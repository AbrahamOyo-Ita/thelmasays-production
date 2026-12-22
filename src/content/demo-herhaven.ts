import type { PublicProgramme } from "@/domain/ops/herhaven";

/** D-033 preview of HerHaven before the database is connected. Labelled "Demo content". Fees are placeholders, not prices. */
export const demoHerHaven: PublicProgramme[] = [
  {
    cohortId: "00000000-0000-4000-8000-00000000e001", slug: "demo-mentorship", title: "Demo mentorship programme", kind: "mentorship",
    summary: "A short description of the programme appears here once Thelma adds it.", cohortName: "Demo cohort", startsOn: "2027-03-01", endsOn: "2027-08-31",
    schedule: "One call a month", location: "Online", feeKobo: "0", placesLeft: 12, closesAt: null,
    form: [
      { id: "why", label: "Why do you want a mentor now?", kind: "long_text", required: true, help: "A few sentences is plenty.", options: [] },
      { id: "track", label: "Which area?", kind: "choice", required: true, help: "", options: ["Career", "Business", "Leadership"] },
      { id: "cv", label: "CV or profile", kind: "file", required: false, help: "PDF or image, up to 4 MB.", options: [] },
    ],
  },
  {
    cohortId: "00000000-0000-4000-8000-00000000e002", slug: "demo-leadership", title: "Demo leadership circle", kind: "leadership",
    summary: "Placeholder text for a paid leadership circle.", cohortName: "Demo cohort", startsOn: "2027-04-10", endsOn: "2027-06-26",
    schedule: "Saturdays, 10:00 AM", location: "Calabar", feeKobo: "5000000", placesLeft: 0, closesAt: null,
    form: [{ id: "role", label: "Your current role", kind: "text", required: true, help: "", options: [] }],
  },
];
