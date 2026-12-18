export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-10 md:px-8 md:pt-8" aria-busy="true">
      <p className="sr-only" role="status">
        Loading enquiries
      </p>
      <div className="h-9 w-48 rounded-input bg-grey-100" />
      <div className="mt-8 h-11 w-full rounded-input bg-grey-100" />
      <ul className="mt-6 flex flex-col gap-2" aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => (
          <li key={i} className="h-20 rounded-card bg-porcelain motion-safe:animate-pulse" />
        ))}
      </ul>
    </div>
  );
}
