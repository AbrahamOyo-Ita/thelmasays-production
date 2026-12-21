export default function Loading() {
  return <div className="pt-3 pb-6 md:pt-5" aria-busy="true"><p role="status" className="sr-only">Loading production projects</p>
    <div className="h-9 w-48 rounded-input bg-grey-200" />
    <div className="mt-6 h-64 rounded-panel bg-white motion-safe:animate-pulse" aria-hidden="true" />
  </div>;
}
