import { useCallback, useEffect, useState } from "react";
import {
  collectForecastWeather,
  fetchDistrictRisks,
  fetchMonitoringStatus,
  fetchStations,
  triggerMonitoringCycle,
} from "../api/client";
import { ErrorAlert } from "../components/ErrorAlert";
import { LoadingSpinner } from "../components/LoadingSpinner";
import { RiskBadge } from "../components/RiskBadge";
import { StatCard } from "../components/StatCard";
import { StationFilterBar } from "../components/StationFilterBar";
import { formatPct, getRiskCategory } from "../utils/risk";

export function OverviewPage({ onSelectStationPage }) {
  const [stations, setStations] = useState([]);
  const [basin, setBasin] = useState("");
  const [riskData, setRiskData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [collecting, setCollecting] = useState(false);
  const [collectMsg, setCollectMsg] = useState(null);
  const [monitoring, setMonitoring] = useState(null);
  const [triggeringMonitor, setTriggeringMonitor] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [stList, risks, monStatus] = await Promise.all([
        fetchStations(basin),
        fetchDistrictRisks(basin).catch((err) => ({ _error: err.message })),
        fetchMonitoringStatus(5).catch(() => null),
      ]);
      setStations(stList);
      setMonitoring(monStatus);
      if (risks?._error) {
        setRiskData(null);
        setError(risks._error);
      } else {
        setRiskData(risks);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [basin]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleCollectLiveForecast() {
    setCollecting(true);
    setCollectMsg(null);
    try {
      const res = await collectForecastWeather({
        basin: basin || null,
        forecast_days: 7,
      });
      setCollectMsg(
        `Collected ${res.records_fetched} live Open-Meteo records across ${res.stations_succeeded}/${res.stations_requested} stations.`
      );
      await loadData();
    } catch (err) {
      setCollectMsg(`Collection failed: ${err.message}`);
    } finally {
      setCollecting(false);
    }
  }

  async function handleRunMonitoring() {
    setTriggeringMonitor(true);
    setCollectMsg(null);
    try {
      const res = await triggerMonitoringCycle();
      setCollectMsg(
        `Monitoring cycle ${res.status}: ${res.predictions_generated || 0} predictions, ${res.alerts_dispatched || 0} alerts.`
      );
      await loadData();
    } catch (err) {
      setCollectMsg(`Monitoring trigger failed: ${err.message}`);
    } finally {
      setTriggeringMonitor(false);
    }
  }

  const districts = riskData?.districts || [];
  const severeOrHigh = districts.filter((d) => {
    const maxProb = Math.max(d.prob_24h, d.prob_48h, d.prob_72h);
    const cat = getRiskCategory(maxProb);
    return cat === "Severe" || cat === "High";
  }).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-white">Overview Dashboard</h2>
          <p className="text-sm text-slate-400">
            Real-time Maharashtra flood-proxy monitoring across Godavari, Krishna &amp; Konkan basins
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleCollectLiveForecast}
            disabled={collecting}
            className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-500 disabled:opacity-50 transition"
          >
            {collecting ? "Fetching Open-Meteo..." : "Refresh Live Open-Meteo Forecast"}
          </button>
          <button
            type="button"
            onClick={handleRunMonitoring}
            disabled={triggeringMonitor}
            className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-50 transition"
          >
            {triggeringMonitor ? "Running Cycle..." : "Run Monitoring Cycle"}
          </button>
        </div>
      </div>

      {collectMsg && (
        <div className="rounded-xl border border-sky-500/30 bg-sky-950/30 px-4 py-3 text-sm text-sky-200">
          {collectMsg}
        </div>
      )}

      <StationFilterBar
        stations={stations}
        selectedBasin={basin}
        onBasinChange={setBasin}
        selectedStationId=""
        onStationChange={(id) => id && onSelectStationPage(id)}
        showStationSelect={true}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Monitored Stations"
          value={stations.length}
          subtext={basin ? `${basin} Basin` : "Across 3 Maharashtra Basins"}
        />
        <StatCard
          label="Active GRU Predictions"
          value={districts.length}
          subtext="24h / 48h / 72h horizons"
          accent="text-emerald-400"
        />
        <StatCard
          label="High / Severe Alerts"
          value={riskData ? severeOrHigh : "—"}
          subtext="Probability ≥ 60%"
          accent={severeOrHigh > 0 ? "text-red-400" : "text-slate-300"}
        />
        <StatCard
          label="Auto Monitor (APScheduler)"
          value={monitoring?.scheduler_running ? "Active" : "Standby"}
          subtext={
            monitoring
              ? `Every ${monitoring.interval_minutes}m • ${monitoring.escalated_districts} escalated`
              : "7-day weather sequence"
          }
          accent={monitoring?.scheduler_running ? "text-emerald-400" : "text-violet-400"}
        />
      </div>

      {loading ? (
        <LoadingSpinner label="Fetching live station predictions from FastAPI..." />
      ) : error ? (
        <ErrorAlert
          title="Live GRU Predictions Unavailable"
          message={error}
          onRetry={loadData}
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/60">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 bg-slate-900 text-xs uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3">Station</th>
                <th className="px-4 py-3">Basin</th>
                <th className="px-4 py-3">24h Risk</th>
                <th className="px-4 py-3">48h Risk</th>
                <th className="px-4 py-3">72h Risk</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {districts.map((d) => (
                <tr key={d.station_id} className="hover:bg-slate-800/40">
                  <td className="px-4 py-3 font-medium text-white">
                    {d.station_name}{" "}
                    <span className="text-xs text-slate-400">({d.station_id})</span>
                  </td>
                  <td className="px-4 py-3 text-slate-300">{d.basin}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <RiskBadge probability={d.prob_24h} />
                      <span className="text-xs text-slate-400">{formatPct(d.prob_24h)}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <RiskBadge probability={d.prob_48h} />
                      <span className="text-xs text-slate-400">{formatPct(d.prob_48h)}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <RiskBadge probability={d.prob_72h} />
                      <span className="text-xs text-slate-400">{formatPct(d.prob_72h)}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => onSelectStationPage(d.station_id)}
                      className="text-xs font-semibold text-sky-400 hover:text-sky-300"
                    >
                      Details →
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
