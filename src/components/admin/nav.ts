export type IconName = "home" | "inbox" | "calendar" | "finance" | "more" | "customers" | "operations" | "content" | "settings" | "site";

/** Mobile bottom bar (PRD §6: Home, Inbox, Calendar, Finance, More). */
export const adminTabs: readonly { label: string; href: string; icon: IconName }[] = [
  { label: "Home", href: "/admin", icon: "home" },
  { label: "Inbox", href: "/admin/inbox", icon: "inbox" },
  { label: "Calendar", href: "/admin/calendar", icon: "calendar" },
  { label: "Finance", href: "/admin/finance", icon: "finance" },
  { label: "More", href: "/admin/more", icon: "more" },
];

/** Desktop sidebar, in groups separated by space: the day, the businesses, the site. */
export const adminSidebar: readonly (readonly { label: string; href: string; icon: IconName }[])[] = [
  [
    { label: "Today", href: "/admin", icon: "home" },
    { label: "Inbox", href: "/admin/inbox", icon: "inbox" },
    { label: "Calendar", href: "/admin/calendar", icon: "calendar" },
  ],
  [
    { label: "Customers", href: "/admin/customers", icon: "customers" },
    { label: "Operations", href: "/admin/operations", icon: "operations" },
    { label: "Finance", href: "/admin/finance", icon: "finance" },
  ],
  [{ label: "Content", href: "/admin/content", icon: "content" }],
];

export const adminFooterNav = { label: "Settings", href: "/admin/settings", icon: "settings" as IconName };
