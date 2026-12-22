export default function Loading() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 animate-pulse">
      <div className="h-44 rounded-[1.75rem] bg-abaca-200/70" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="rounded-2xl border border-abaca-200 bg-white p-5 shadow-xs">
            <div className="h-3 w-28 rounded bg-abaca-200" />
            <div className="mt-3 h-8 w-20 rounded bg-abaca-200" />
            <div className="mt-2 h-3 w-40 rounded bg-abaca-100" />
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-56 rounded-2xl border border-abaca-200 bg-white p-5 shadow-xs" />
        ))}
      </div>
    </div>
  );
}
