export function StatCard({ label, value, subtext, accent = "text-emerald-300" }) {
  return (
    <div className="rounded-2xl border border-white/15 bg-white/[0.08] p-5 backdrop-blur-md">
      <p className="text-xs font-semibold uppercase tracking-wider text-white/60">
        {label}
      </p>
      <p className={`mt-2 text-2xl font-bold ${accent}`}>{value}</p>
      {subtext && <p className="mt-1 text-xs text-white/65">{subtext}</p>}
    </div>
  );
}
