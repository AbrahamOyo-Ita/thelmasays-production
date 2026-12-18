export default function Loading() {
  return (
    <div className="w-full pt-3 pb-6 md:pt-5" aria-busy="true">
      <p className="sr-only" role="status">
        Loading enquiries
      </p>
      <div className="h-9 w-48 rounded-input bg-grey-200" />
      <div className="mt-8 h-11 w-full rounded-panel bg-white" />
      <ul className="mt-6 flex flex-col gap-2" aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => (
          <li key={i} className="h-20 rounded-panel bg-white motion-safe:animate-pulse" />
        ))}
      </ul>
    </div>
  );
}
