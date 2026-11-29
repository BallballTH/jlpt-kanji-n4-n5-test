/** Shown instantly on tab switch while the server renders the page. */
export default function Loading() {
  return (
    <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="กำลังโหลด">
      <div className="h-8 w-40 rounded-lg bg-line/70" />
      <div className="card h-28" />
      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
        {Array.from({ length: 12 }, (_, i) => (
          <div key={i} className="card h-32" />
        ))}
      </div>
    </div>
  );
}
