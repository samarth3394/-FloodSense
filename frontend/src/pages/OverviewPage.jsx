import { useCallback, useEffect, useState } from "react";
import {
  collectForecastWeather,
  fetchDistrictRisks,
  fetchMonitoringStatus,
  fetchStations,
  sendTestWhatsAppAlert,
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
  const [testWaNumber, setTestWaNumber] = useState("+919511798326");
  const [sendingTestWa, setSendingTestWa] = useState(false);
  const [testWaResult, setTestWaResult] = useState(null);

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

  async function handleSendTestWhatsApp(e) {
    e.preventDefault();
    setSendingTestWa(true);
    setTestWaResult(null);
    try {
      const res = await sendTestWhatsAppAlert({
        whatsapp_number: testWaNumber,
        station_id: stations[0]?.station_id || "MH-GOD-01",
      });
      setTestWaResult(res);
    } catch (err) {
      setTestWaResult({ status: "failed", error_message: err?.message });
    } finally {
      setSendingTestWa(false);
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
          <p className="text-sm text-white/70">
            Real-time Maharashtra flood-proxy monitoring across Godavari, Krishna &amp; Konkan basins
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleCollectLiveForecast}
            disabled={collecting}
            className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-slate-900 shadow-sm hover:bg-slate-100 disabled:opacity-50 transition"
          >
            {collecting ? "Fetching Open-Meteo..." : "Refresh Live Open-Meteo Forecast"}
          </button>
          <button
            type="button"
            onClick={handleRunMonitoring}
            disabled={triggeringMonitor}
            className="rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-sm font-semibold text-white backdrop-blur-md hover:bg-white/20 disabled:opacity-50 transition"
          >
            {triggeringMonitor ? "Running Cycle..." : "Run Monitoring Cycle"}
          </button>
        </div>
      </div>

      {collectMsg && (
        <div className="rounded-2xl border border-emerald-300/30 bg-emerald-400/15 px-4 py-3 text-sm text-emerald-100 backdrop-blur-md">
          {collectMsg}
        </div>
      )}

      {/* Admin Test WhatsApp Alert Card */}
      <form
        onSubmit={handleSendTestWhatsApp}
        className="flex flex-col gap-3 rounded-2xl border border-emerald-300/25 bg-white/[0.06] p-4 backdrop-blur-md sm:flex-row sm:items-center sm:justify-between"
      >
        <div>
          <p className="text-sm font-semibold text-white">
            Test Twilio WhatsApp Alert
          </p>
          <p className="text-xs text-white/65">
            Make sure the phone sent <code className="text-emerald-200">join twilio-trial</code> to your Twilio Sandbox in the last 72h.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <input
            type="tel"
            required
            placeholder="+919511798326"
            value={testWaNumber}
            onChange={(e) => setTestWaNumber(e.target.value)}
            className="rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-sm text-white placeholder-white/40 focus:border-emerald-300/60 focus:outline-none"
          />
          <button
            type="submit"
            disabled={sendingTestWa}
            className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 transition"
          >
            {sendingTestWa ? "Sending..." : "Send Test WhatsApp"}
          </button>
        </div>
      </form>

      {testWaResult && (
        <div
          className={`rounded-2xl border px-4 py-3 text-xs ${
            testWaResult.status === "sent"
              ? "border-emerald-300/35 bg-emerald-400/15 text-emerald-100"
              : "border-rose-400/35 bg-rose-500/15 text-rose-200"
          }`}
        >
          {testWaResult.status === "sent"
            ? `WhatsApp alert sent to ${testWaResult.to} (SID: ${testWaResult.twilio_sid})`
            : `WhatsApp ${testWaResult.status}: ${testWaResult.error_message || "Check Twilio Sandbox join status"}`}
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
          accent="text-white"
        />
        <StatCard
          label="Active GRU Predictions"
          value={districts.length}
          subtext="24h / 48h / 72h horizons"
          accent="text-emerald-300"
        />
        <StatCard
          label="High / Severe Alerts"
          value={riskData ? severeOrHigh : "—"}
          subtext="Probability ≥ 60%"
          accent={severeOrHigh > 0 ? "text-rose-300" : "text-white"}
        />
        <StatCard
          label="Auto Monitor (APScheduler)"
          value={monitoring?.scheduler_running ? "Active" : "Standby"}
          subtext={
            monitoring
              ? `Every ${monitoring.interval_minutes}m • ${monitoring.escalated_districts} escalated`
              : "7-day weather sequence"
          }
          accent={monitoring?.scheduler_running ? "text-emerald-300" : "text-sky-300"}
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
        <div className="overflow-x-auto rounded-2xl border border-white/15 bg-white/[0.08] backdrop-blur-md">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-white/15 bg-black/20 text-xs uppercase text-white/65">
              <tr>
                <th className="px-4 py-3.5">Station</th>
                <th className="px-4 py-3.5">Basin</th>
                <th className="px-4 py-3.5">24h Risk</th>
                <th className="px-4 py-3.5">48h Risk</th>
                <th className="px-4 py-3.5">72h Risk</th>
                <th className="px-4 py-3.5">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {districts.map((d) => (
                <tr key={d.station_id} className="hover:bg-white/[0.06] transition">
                  <td className="px-4 py-3 font-medium text-white">
                    {d.station_name}{" "}
                    <span className="text-xs font-normal text-white/55">
                      ({d.station_id})
                    </span>
                  </td>
                  <td className="px-4 py-3 text-white/80">{d.basin}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <RiskBadge probability={d.prob_24h} />
                      <span className="text-xs text-white/70">
                        {formatPct(d.prob_24h)}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <RiskBadge probability={d.prob_48h} />
                      <span className="text-xs text-white/70">
                        {formatPct(d.prob_48h)}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <RiskBadge probability={d.prob_72h} />
                      <span className="text-xs text-white/70">
                        {formatPct(d.prob_72h)}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => onSelectStationPage(d.station_id)}
                      className="text-xs font-semibold text-emerald-300 hover:text-emerald-200"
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
