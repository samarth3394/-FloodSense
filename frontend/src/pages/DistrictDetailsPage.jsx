import { useCallback, useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  fetchDistrictRisk,
  fetchLiveStationForecast,
  fetchStations,
  subscribeToAlerts,
} from "../api/client";
import { ErrorAlert } from "../components/ErrorAlert";
import { LoadingSpinner } from "../components/LoadingSpinner";
import { RiskBadge } from "../components/RiskBadge";
import { StationFilterBar } from "../components/StationFilterBar";
import { formatPct } from "../utils/risk";

export function DistrictDetailsPage({ initialStationId }) {
  const [stations, setStations] = useState([]);
  const [basin, setBasin] = useState("");
  const [stationId, setStationId] = useState(initialStationId || "MH-GOD-01");
  const [risk, setRisk] = useState(null);
  const [forecast, setForecast] = useState([]);
  const [loading, setLoading] = useState(true);
  const [riskError, setRiskError] = useState(null);
  const [forecastError, setForecastError] = useState(null);

  // Alert subscription form state
  const [subName, setSubName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [threshold, setThreshold] = useState(0.75);
  const [subStatus, setSubStatus] = useState(null);

  useEffect(() => {
    fetchStations().then(setStations).catch(() => {});
  }, []);

  useEffect(() => {
    if (initialStationId) setStationId(initialStationId);
  }, [initialStationId]);

  const loadStationDetails = useCallback(async () => {
    if (!stationId) return;
    setLoading(true);
    setRiskError(null);
    setForecastError(null);

    const [riskRes, fcRes] = await Promise.allSettled([
      fetchDistrictRisk(stationId),
      fetchLiveStationForecast(stationId, 7),
    ]);

    if (riskRes.status === "fulfilled") {
      setRisk(riskRes.value);
    } else {
      setRisk(null);
      setRiskError(riskRes.reason?.message || "GRU prediction unavailable.");
    }

    if (fcRes.status === "fulfilled") {
      setForecast(fcRes.value);
    } else {
      setForecast([]);
      setForecastError(fcRes.reason?.message || "Live Open-Meteo forecast unavailable.");
    }
    setLoading(false);
  }, [stationId]);

  useEffect(() => {
    loadStationDetails();
  }, [loadStationDetails]);

  async function handleSubscribe(e) {
    e.preventDefault();
    setSubStatus(null);
    try {
      const res = await subscribeToAlerts({
        subscriber_name: subName,
        whatsapp_number: whatsapp,
        station_id: stationId,
        risk_threshold: Number(threshold),
      });
      setSubStatus({
        ok: true,
        text: `Subscribed ${res.subscriber_name} (${res.whatsapp_number}) for ${res.station_id}.`,
      });
      setSubName("");
      setWhatsapp("");
    } catch (err) {
      setSubStatus({ ok: false, text: err.message });
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-white">District Risk Details</h2>
        <p className="text-sm text-slate-400">
          24h, 48h, and 72h GRU predictions, live Open-Meteo 7-day forecast, and WhatsApp alerts
        </p>
      </div>

      <StationFilterBar
        stations={stations}
        selectedBasin={basin}
        onBasinChange={setBasin}
        selectedStationId={stationId}
        onStationChange={setStationId}
      />

      {loading ? (
        <LoadingSpinner label={`Loading live data for ${stationId}...`} />
      ) : (
        <>
          {/* Multi-Horizon Prediction Cards */}
          {riskError ? (
            <ErrorAlert
              title="GRU Risk Prediction Unavailable"
              message={riskError}
              onRetry={loadStationDetails}
            />
          ) : (
            risk && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  {[
                    { label: "24-Hour Horizon", prob: risk.prob_24h },
                    { label: "48-Hour Horizon", prob: risk.prob_48h },
                    { label: "72-Hour Horizon", prob: risk.prob_72h },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl border border-slate-800 bg-slate-900/70 p-5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                          {item.label}
                        </span>
                        <RiskBadge probability={item.prob} />
                      </div>
                      <p className="mt-3 text-3xl font-bold text-white">
                        {formatPct(item.prob)}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        As of {risk.as_of_date} • {risk.station_name}
                      </p>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-slate-400">{risk.disclaimer}</p>
              </div>
            )
          )}

          {/* Live 7-Day Open-Meteo Forecast Chart */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
            <h3 className="text-sm font-semibold text-white">
              Live 7-Day Open-Meteo Rainfall Forecast ({stationId})
            </h3>
            {forecastError ? (
              <div className="mt-3">
                <ErrorAlert title="Forecast Unavailable" message={forecastError} />
              </div>
            ) : (
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={forecast}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="date" stroke="#94a3b8" fontSize={12} />
                    <YAxis stroke="#94a3b8" fontSize={12} unit=" mm" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0f172a",
                        borderColor: "#334155",
                        color: "#f8fafc",
                      }}
                    />
                    <Bar
                      dataKey="precipitation_mm"
                      name="Precipitation (mm)"
                      fill="#38bdf8"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* WhatsApp Alert Subscription */}
          <form
            onSubmit={handleSubscribe}
            className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-4"
          >
            <h3 className="text-sm font-semibold text-white">
              Subscribe to WhatsApp Flood Alerts ({stationId})
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                required
                placeholder="Subscriber Name"
                value={subName}
                onChange={(e) => setSubName(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-sky-500 focus:outline-none"
              />
              <input
                type="text"
                required
                placeholder="+919876543210"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-sky-500 focus:outline-none"
              />
              <input
                type="number"
                step="0.05"
                min="0.1"
                max="1.0"
                value={threshold}
                onChange={(e) => setThreshold(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-sky-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 transition"
            >
              Subscribe to Alerts
            </button>
            {subStatus && (
              <p
                className={`text-xs ${
                  subStatus.ok ? "text-emerald-400" : "text-red-400"
                }`}
              >
                {subStatus.text}
              </p>
            )}
          </form>
        </>
      )}
    </div>
  );
}
