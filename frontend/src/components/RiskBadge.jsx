import { RISK_STYLES, getRiskCategory } from "../utils/risk";

export function RiskBadge({ category, probability }) {
  const resolved =
    category && RISK_STYLES[category] ? category : getRiskCategory(probability);
  const style = RISK_STYLES[resolved] || RISK_STYLES.Unknown;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style.badge}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      {resolved}
    </span>
  );
}
