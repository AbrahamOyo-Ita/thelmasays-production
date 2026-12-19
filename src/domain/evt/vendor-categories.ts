export const VENDOR_CATEGORIES = ["fashion", "beauty", "food", "drinks", "books", "crafts", "services", "other"] as const;
export type VendorCategory = (typeof VENDOR_CATEGORIES)[number];
export const CATEGORY_LABEL: Record<VendorCategory, string> = {
  fashion: "Fashion", beauty: "Beauty", food: "Food", drinks: "Drinks", books: "Books", crafts: "Crafts", services: "Services", other: "Other",
};
