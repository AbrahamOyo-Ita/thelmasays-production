import type { Status } from "@/components/ui/labels";

/** Shared with client components: no server imports. */
export type VacancyStatus = "draft" | "under_review" | "published" | "closed" | "filled" | "archived";
export type EmployerStatus = "pending" | "under_review" | "verified" | "rejected" | "suspended";
export type ApplicationStage = "submitted" | "screening" | "shortlisted" | "interview" | "offer" | "placed" | "rejected" | "withdrawn";
export type WorkMode = "on_site" | "hybrid" | "remote";

export const PIPELINE: ApplicationStage[] = ["submitted", "screening", "shortlisted", "interview", "offer", "placed"];
export const STAGE_LABEL: Record<ApplicationStage, string> = {
  submitted: "Submitted", screening: "Screening", shortlisted: "Shortlisted", interview: "Interview", offer: "Offer", placed: "Placed",
  rejected: "Rejected", withdrawn: "Withdrawn",
};
export const VACANCY_STATUS: Record<VacancyStatus, { tone: Status; label: string }> = {
  draft: { tone: "neutral", label: "Draft" }, under_review: { tone: "warning", label: "In review" }, published: { tone: "success", label: "Live" },
  closed: { tone: "neutral", label: "Closed" }, filled: { tone: "info", label: "Filled" }, archived: { tone: "neutral", label: "Archived" },
};
export const EMPLOYER_STATUS: Record<EmployerStatus, { tone: Status; label: string }> = {
  pending: { tone: "warning", label: "To check" }, under_review: { tone: "info", label: "Checking" }, verified: { tone: "success", label: "Verified" },
  rejected: { tone: "danger", label: "Rejected" }, suspended: { tone: "danger", label: "Suspended" },
};
export const WORK_MODE: Record<WorkMode, string> = { on_site: "On site", hybrid: "Hybrid", remote: "Remote" };
export const EMPLOYMENT_TYPE: Record<string, string> = {
  full_time: "Full time", part_time: "Part time", contract: "Contract", temporary: "Temporary", internship: "Internship",
};
export const REJECTION_REASONS: Record<string, string> = {
  experience: "Not enough relevant experience", skills: "Skills do not match", qualifications: "Missing a required qualification",
  location: "Location does not work", salary: "Salary expectations do not match", role_filled: "Role filled", no_response: "No response from candidate", other: "Other",
};
export const JOB_POSTING_TYPE: Record<string, string> = {
  full_time: "FULL_TIME", part_time: "PART_TIME", contract: "CONTRACTOR", temporary: "TEMPORARY", internship: "INTERN",
};
