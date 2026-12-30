/**
 * Admin navigation (D-032). The rail lists every section; the top pills the five used most. D-078: Messages is second
 * everywhere, because a waiting customer is the most urgent thing on the screen. On phones it replaces Finance in the
 * tab bar (Finance is one tap away under More).
 */
export const adminRail = [
  { label: "Today", href: "/admin", icon: "home" },
  { label: "Messages", href: "/admin/messages", icon: "messages" },
  { label: "Inbox", href: "/admin/inbox", icon: "inbox" },
  { label: "Enquiries", href: "/admin/enquiries", icon: "enquiries" },
  { label: "Customers", href: "/admin/customers", icon: "customers" },
  { label: "Operations", href: "/admin/operations", icon: "operations" },
  { label: "Calendar", href: "/admin/calendar", icon: "calendar" },
  { label: "Finance", href: "/admin/finance", icon: "finance" },
  { label: "Content", href: "/admin/content", icon: "content" },
] as const;

export const adminRailFooter = [
  { label: "Settings", href: "/admin/settings", icon: "settings" },
  { label: "More", href: "/admin/more", icon: "help" },
] as const;

export const adminTopTabs = [
  { label: "Today", href: "/admin" },
  { label: "Messages", href: "/admin/messages" },
  { label: "Enquiries", href: "/admin/enquiries" },
  { label: "Calendar", href: "/admin/calendar" },
  { label: "Finance", href: "/admin/finance" },
] as const;

export const adminTabs = [
  { label: "Home", href: "/admin", icon: "home" },
  { label: "Messages", href: "/admin/messages", icon: "messages" },
  { label: "Inbox", href: "/admin/inbox", icon: "inbox" },
  { label: "Calendar", href: "/admin/calendar", icon: "calendar" },
  { label: "More", href: "/admin/more", icon: "more" },
] as const;

/** Business modules (PRD §6: one tap away under More). */
export const adminModules = [
  { label: "Training", href: "/admin/training" },
  { label: "HerHaven", href: "/admin/herhaven" },
  { label: "Events", href: "/admin/events" },
  { label: "Recruitment", href: "/admin/recruitment" },
  { label: "Reports", href: "/admin/reports" },
] as const;

/** Every section, for the More page. */
export const adminSidebar = [...adminRail, ...adminModules, ...adminRailFooter].map(({ label, href }) => ({ label, href }));

export const isActivePath = (pathname: string, href: string) => (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href));
