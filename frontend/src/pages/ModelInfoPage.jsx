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
        <h2 className="text-2xl font-bold text-white">Model Information</h2>
        <p className="text-sm text-white/70">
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
            <div className="rounded-2xl border border-amber-300/35 bg-amber-400/15 p-4 text-xs text-amber-100 backdrop-blur-md">
              <strong>Proxy-Label Limitation:</strong> {info.limitation_notice}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label="Model" value={info.model_name} subtext={info.framework} accent="text-white" />
              <StatCard
                label="Checkpoint Status"
                value={info.is_loaded ? "Loaded" : "Not Loaded"}
                accent={info.is_loaded ? "text-emerald-300" : "text-amber-300"}
              />
              <StatCard
                label="Sequence Window"
                value={`${info.sequence_length} Days`}
                subtext="Chronological input"
                accent="text-white"
              />
              <StatCard
                label="Horizons"
                value={info.horizons.join(" / ")}
                accent="text-sky-300"
              />
            </div>

            {info.load_error && (
              <ErrorAlert title="Model Load Notice" message={info.load_error} />
            )}

            {metricsChartData.length > 0 && (
              <div className="rounded-2xl border border-white/15 bg-white/[0.08] p-5 backdrop-blur-md">
                <h3 className="text-sm font-semibold text-white">
                  Test Evaluation Metrics by Horizon (Proxy Labels)
                </h3>
                <div className="mt-4 h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={metricsChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.12)" />
                      <XAxis dataKey="horizon" stroke="rgba(255,255,255,0.65)" />
                      <YAxis stroke="rgba(255,255,255,0.65)" domain={[0, 1]} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "rgba(15, 27, 21, 0.92)",
                          borderColor: "rgba(255,255,255,0.2)",
                          borderRadius: "12px",
                          color: "#ffffff",
                        }}
                      />
                      <Legend />
                      <Bar dataKey="Precision" fill="#38bdf8" />
                      <Bar dataKey="Recall" fill="#34d399" />
                      <Bar dataKey="F1-Score" fill="#a78bfa" />
                      <Bar dataKey="Brier Score" fill="#fbbf24" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {info.feature_columns?.length > 0 && (
              <div className="rounded-2xl border border-white/15 bg-white/[0.08] p-5 backdrop-blur-md">
                <h3 className="text-sm font-semibold text-white">
                  Input Features ({info.feature_columns.length})
                </h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  {info.feature_columns.map((col) => (
                    <span
                      key={col}
                      className="rounded-lg border border-emerald-300/25 bg-emerald-400/15 px-2.5 py-1 text-xs font-mono text-emerald-200"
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
