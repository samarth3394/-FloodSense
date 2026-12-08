import { useCallback, useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fetchModelInfo, fetchModelMetrics } from "../api/client";
import { ErrorAlert } from "../components/ErrorAlert";
import { LoadingSpinner } from "../components/LoadingSpinner";
import { StatCard } from "../components/StatCard";

export function ModelInfoPage() {
  const [info, setInfo] = useState(null);
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadModel = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const infoRes = await fetchModelInfo();
      setInfo(infoRes);
      try {
        const metricsRes = await fetchModelMetrics();
        setMetrics(metricsRes);
      } catch {
        setMetrics(null);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadModel();
  }, [loadModel]);

  const metricsChartData = metrics?.per_horizon
    ? Object.entries(metrics.per_horizon).map(([horizon, vals]) => ({
        horizon,
        Precision: vals.precision,
        Recall: vals.recall,
        "F1-Score": vals.f1_score,
        "Brier Score": vals.brier_score,
      }))
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Model Information</h2>
        <p className="text-sm text-slate-500">
          PyTorch GRU architecture, input features, and evaluation metrics
        </p>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading model metadata..." />
      ) : error ? (
        <ErrorAlert title="Model Info Error" message={error} onRetry={loadModel} />
      ) : (
        info && (
          <>
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
              <strong>Proxy-Label Limitation:</strong> {info.limitation_notice}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label="Model" value={info.model_name} subtext={info.framework} />
              <StatCard
                label="Checkpoint Status"
                value={info.is_loaded ? "Loaded" : "Not Loaded"}
                accent={info.is_loaded ? "text-emerald-600" : "text-amber-600"}
              />
              <StatCard
                label="Sequence Window"
                value={`${info.sequence_length} Days`}
                subtext="Chronological input"
              />
              <StatCard
                label="Horizons"
                value={info.horizons.join(" / ")}
                accent="text-indigo-600"
              />
            </div>

            {info.load_error && (
              <ErrorAlert title="Model Load Notice" message={info.load_error} />
            )}

            {metricsChartData.length > 0 && (
              <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs">
                <h3 className="text-sm font-semibold text-slate-900">
                  Test Evaluation Metrics by Horizon (Proxy Labels)
                </h3>
                <div className="mt-4 h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={metricsChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="horizon" stroke="#64748b" />
                      <YAxis stroke="#64748b" domain={[0, 1]} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#ffffff",
                          borderColor: "#e2e8f0",
                          borderRadius: "12px",
                          color: "#0f172a",
                        }}
                      />
                      <Legend />
                      <Bar dataKey="Precision" fill="#0284c7" />
                      <Bar dataKey="Recall" fill="#10b981" />
                      <Bar dataKey="F1-Score" fill="#6366f1" />
                      <Bar dataKey="Brier Score" fill="#f59e0b" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {info.feature_columns?.length > 0 && (
              <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs">
                <h3 className="text-sm font-semibold text-slate-900">
                  Input Features ({info.feature_columns.length})
                </h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  {info.feature_columns.map((col) => (
                    <span
                      key={col}
                      className="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-mono text-sky-700"
                    >
                      {col}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </>
        )
      )}
    </div>
  );
}
