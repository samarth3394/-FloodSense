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
    badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    dot: "bg-emerald-400",
    hex: "#10b981",
  },
  Medium: {
    badge: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    dot: "bg-amber-400",
    hex: "#f59e0b",
  },
  High: {
    badge: "bg-orange-500/15 text-orange-300 border-orange-500/30",
    dot: "bg-orange-400",
    hex: "#f97316",
  },
  Severe: {
    badge: "bg-red-500/15 text-red-300 border-red-500/40",
    dot: "bg-red-500",
    hex: "#ef4444",
  },
  Unknown: {
    badge: "bg-slate-500/15 text-slate-300 border-slate-500/30",
    dot: "bg-slate-400",
    hex: "#64748b",
  },
};

export function formatPct(prob) {
  if (prob === null || prob === undefined || Number.isNaN(prob)) return "—";
  return `${(prob * 100).toFixed(1)}%`;
}

export const BASINS = ["", "Godavari", "Krishna", "Konkan"];
