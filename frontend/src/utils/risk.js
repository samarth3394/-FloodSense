/**
 * Map a predicted probability [0, 1] to the 4 disaster monitoring risk tiers:
 * Low, Medium, High, Severe.
 */
export function getRiskCategory(probability) {
  if (probability === null || probability === undefined || Number.isNaN(probability)) {
    return "Unknown";
  }
  if (probability >= 0.8) return "Severe";
  if (probability >= 0.6) return "High";
  if (probability >= 0.35) return "Medium";
  return "Low";
}

export const RISK_STYLES = {
  Low: {
    badge: "bg-emerald-400/15 text-emerald-200 border-emerald-300/30",
    dot: "bg-emerald-400",
    hex: "#10b981",
  },
  Medium: {
    badge: "bg-amber-400/15 text-amber-200 border-amber-300/30",
    dot: "bg-amber-400",
    hex: "#f59e0b",
  },
  High: {
    badge: "bg-orange-400/15 text-orange-200 border-orange-300/30",
    dot: "bg-orange-400",
    hex: "#f97316",
  },
  Severe: {
    badge: "bg-rose-500/20 text-rose-200 border-rose-400/35",
    dot: "bg-rose-400",
    hex: "#ef4444",
  },
  Unknown: {
    badge: "bg-white/10 text-white/75 border-white/20",
    dot: "bg-slate-400",
    hex: "#64748b",
  },
};

export function formatPct(prob) {
  if (prob === null || prob === undefined || Number.isNaN(prob)) return "—";
  return `${(prob * 100).toFixed(1)}%`;
}

export const BASINS = ["", "Godavari", "Krishna", "Konkan"];
