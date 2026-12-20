export default function Loading() {
  return (
    <div className="mx-auto max-w-2xl space-y-4" aria-busy="true" aria-label="Loading">
      {[0, 1, 2].map((i) => (
        <div key={i} className="glass rounded-card p-4">
          <div className="flex items-center gap-3">
            <div className="shimmer h-11 w-11 rounded-full" />
            <div className="flex-1 space-y-2">
              <div className="shimmer h-3 w-1/3 rounded-full" />
              <div className="shimmer h-3 w-1/5 rounded-full" />
            </div>
          </div>
          <div className="shimmer mt-4 h-3 w-full rounded-full" />
          <div className="shimmer mt-2 h-3 w-4/5 rounded-full" />
          <div className="shimmer mt-4 h-48 w-full rounded-2xl" />
        </div>
      ))}
    </div>
  );
}
