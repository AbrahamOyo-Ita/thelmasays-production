import "server-only";
import { demoVacancies } from "@/content/demo-vacancies";
import { databaseConfigured } from "@/lib/db/server";
import { demoAllowed } from "@/lib/demo";
import { formatNaira } from "@/lib/money";
import { getPublicVacancy, listPublicVacancies, type PublicVacancy, type PublicVacancyCard } from "./recruitment";

export async function loadVacancies(): Promise<{ vacancies: PublicVacancyCard[]; demo: boolean; unavailable: boolean }> {
  if (databaseConfigured()) {
    try {
      return { vacancies: await listPublicVacancies(), demo: false, unavailable: false };
    } catch (error) {
      console.error("jobs list failed", (error as { code?: string }).code ?? "unknown");
      return { vacancies: [], demo: false, unavailable: true };
    }
  }
  return demoAllowed() ? { vacancies: demoVacancies, demo: true, unavailable: false } : { vacancies: [], demo: false, unavailable: true };
}

export async function loadVacancy(slug: string): Promise<{ vacancy: PublicVacancy; demo: boolean } | null> {
  if (databaseConfigured()) {
    const v = await getPublicVacancy(slug);
    return v ? { vacancy: v, demo: false } : null;
  }
  const d = demoAllowed() ? demoVacancies.find((v) => v.slug === slug) : undefined;
  return d ? { vacancy: d, demo: true } : null;
}

export function salaryText(v: Pick<PublicVacancyCard, "salaryMinKobo" | "salaryMaxKobo" | "salaryPeriod">): string | null {
  const per = v.salaryPeriod === "year" ? "a year" : "a month";
  const min = v.salaryMinKobo ? formatNaira(BigInt(v.salaryMinKobo)) : null;
  const max = v.salaryMaxKobo ? formatNaira(BigInt(v.salaryMaxKobo)) : null;
  if (min && max) return min === max ? `${min} ${per}` : `${min} to ${max} ${per}`;
  if (min) return `From ${min} ${per}`;
  if (max) return `Up to ${max} ${per}`;
  return null;
}
