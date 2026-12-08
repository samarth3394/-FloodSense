export function LoadingSpinner({ label = "Loading live data..." }) {
  return (
    <div className="flex items-center justify-center gap-3 py-12 text-white/80">
      <div className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-300 border-t-transparent" />
      <span className="text-sm font-medium">{label}</span>
    </div>
  );
}
