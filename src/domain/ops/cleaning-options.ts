import { demoServiceAreas } from "@/content/demo";

/** CLN customer flow options. Zod-free so the form can render without loading the schema. */
export const CLEANING_SERVICES = [
  { value: "residential", title: "Residential", description: "Regular cleaning for your home, room by room." },
  { value: "deep", title: "Deep clean", description: "Top to bottom, inside cupboards, behind appliances." },
  { value: "office", title: "Office", description: "Workspaces, meeting rooms, kitchens and washrooms." },
  { value: "post_construction", title: "Post-construction", description: "Dust, paint and debris cleared after building work." },
] as const;

export const TIME_WINDOWS = [
  { value: "morning", title: "Morning", description: "8:00 AM to 12:00 PM" },
  { value: "afternoon", title: "Afternoon", description: "12:00 PM to 5:00 PM" },
] as const;

export const PROPERTY_TYPES = ["Apartment or flat", "Duplex or house", "Office", "Shop or commercial", "Other"] as const;

export const AREA_OTHER = "Somewhere else";
export const SERVICE_AREAS = [...demoServiceAreas, AREA_OTHER] as const;

export const isOutOfArea = (area: string) => area === AREA_OTHER;
