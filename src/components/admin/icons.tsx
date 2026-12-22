import type { IconName } from "./nav";

/** One stroke family for the admin: 24 px grid, 1.6 stroke, round joins. */
const paths: Record<IconName, React.ReactNode> = {
  home: (
    <>
      <path d="M4 10.2 12 4l8 6.2V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" />
    </>
  ),
  inbox: (
    <>
      <path d="M4 13.5h4.2l1.6 2.5h4.4l1.6-2.5H20" />
      <path d="M6.2 5h11.6L20 13.5V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-5.5z" />
    </>
  ),
  calendar: (
    <>
      <rect x="4" y="5.5" width="16" height="14.5" rx="2.5" />
      <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
      <circle cx="12" cy="15" r="1.2" fill="currentColor" stroke="none" />
    </>
  ),
  finance: (
    <>
      <rect x="3.5" y="6" width="17" height="12.5" rx="2.5" />
      <path d="M3.5 10.5h17M7.5 15h3" />
    </>
  ),
  more: <path d="M6 12h.01M12 12h.01M18 12h.01" strokeWidth="3" />,
  customers: (
    <>
      <circle cx="9.5" cy="8.5" r="3.5" />
      <path d="M3.5 19.5c.6-3.3 3-5.3 6-5.3s5.4 2 6 5.3" />
      <path d="M15.5 5.3a3.5 3.5 0 0 1 0 6.4M18 14.6c1.4.8 2.3 2.4 2.6 4.9" />
    </>
  ),
  operations: (
    <>
      <path d="M5 6.5h14M5 12h14M5 17.5h8" />
      <circle cx="17.5" cy="17.5" r="2" />
    </>
  ),
  content: (
    <>
      <path d="M5 20V8.5a7 7 0 0 1 14 0V20" />
      <path d="M9 20v-7.5a3 3 0 0 1 6 0V20M3.5 20h17" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3.5v2.2M12 18.3v2.2M20.5 12h-2.2M5.7 12H3.5M18 6l-1.6 1.6M7.6 16.4 6 18M18 18l-1.6-1.6M7.6 7.6 6 6" />
    </>
  ),
  site: (
    <>
      <path d="M14 4.5h5.5V10M19.5 4.5 11 13" />
      <path d="M18 14v4.5a1 1 0 0 1-1 1H5.5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1H10" />
    </>
  ),
};

export function AdminIcon({ name, className, size = 22 }: { name: IconName; className?: string; size?: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className}>
      {paths[name]}
    </svg>
  );
}
