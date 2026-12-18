export const adminTabs = [
  { label: "Home", href: "/admin", icon: "home" },
  { label: "Inbox", href: "/admin/inbox", icon: "inbox" },
  { label: "Calendar", href: "/admin/calendar", icon: "calendar" },
  { label: "Finance", href: "/admin/finance", icon: "finance" },
  { label: "More", href: "/admin/more", icon: "more" },
] as const;

export const adminSidebar = [
  { label: "Today", href: "/admin" },
  { label: "Inbox", href: "/admin/inbox" },
  { label: "Enquiries", href: "/admin/enquiries" },
  { label: "Customers", href: "/admin/customers" },
  { label: "Operations", href: "/admin/operations" },
  { label: "Calendar", href: "/admin/calendar" },
  { label: "Finance", href: "/admin/finance" },
  { label: "Content", href: "/admin/content" },
  { label: "Settings", href: "/admin/settings" },
] as const;

export type IconName = (typeof adminTabs)[number]["icon"];
