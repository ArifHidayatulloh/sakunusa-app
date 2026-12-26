export default function AppLoading() {
  return (
    <div className="animate-pulse space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="h-28 rounded-xl border border-slate-200 bg-white p-5"
          >
            <div className="h-3 w-28 rounded bg-slate-200" />
            <div className="mt-4 h-6 w-36 rounded bg-slate-200" />
            <div className="mt-2 h-3 w-24 rounded bg-slate-100" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="h-80 rounded-xl border border-slate-200 bg-white p-5" />
        <div className="h-80 rounded-xl border border-slate-200 bg-white p-5" />
      </div>

      <div className="h-64 rounded-xl border border-slate-200 bg-white p-5" />
    </div>
  );
}
