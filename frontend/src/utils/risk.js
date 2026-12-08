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
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dot: "bg-emerald-500",
    hex: "#10b981",
  },
  Medium: {
    badge: "bg-amber-50 text-amber-700 border-amber-200",
    dot: "bg-amber-500",
    hex: "#f59e0b",
  },
  High: {
    badge: "bg-orange-50 text-orange-700 border-orange-200",
    dot: "bg-orange-500",
    hex: "#f97316",
  },
  Severe: {
    badge: "bg-rose-50 text-rose-700 border-rose-200",
    dot: "bg-rose-500",
    hex: "#ef4444",
  },
  Unknown: {
    badge: "bg-slate-100 text-slate-600 border-slate-200",
    dot: "bg-slate-400",
    hex: "#64748b",
  },
};

export function formatPct(prob) {
  if (prob === null || prob === undefined || Number.isNaN(prob)) return "—";
  return `${(prob * 100).toFixed(1)}%`;
}

export const BASINS = ["", "Godavari", "Krishna", "Konkan"];
