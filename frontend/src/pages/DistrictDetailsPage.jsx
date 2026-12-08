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
        <h2 className="text-2xl font-bold text-slate-900">
          District Risk Details
        </h2>
        <p className="text-sm text-slate-500">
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
                      className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                          {item.label}
                        </span>
                        <RiskBadge probability={item.prob} />
                      </div>
                      <p className="mt-3 text-3xl font-bold text-slate-900">
                        {formatPct(item.prob)}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        As of {risk.as_of_date} • {risk.station_name}
                      </p>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-slate-500">{risk.disclaimer}</p>
              </div>
            )
          )}

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs">
            <h3 className="text-sm font-semibold text-slate-900">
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
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="date" stroke="#64748b" fontSize={12} />
                    <YAxis stroke="#64748b" fontSize={12} unit=" mm" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#ffffff",
                        borderColor: "#e2e8f0",
                        borderRadius: "12px",
                        color: "#0f172a",
                      }}
                    />
                    <Bar
                      dataKey="precipitation_mm"
                      name="Precipitation (mm)"
                      fill="#0284c7"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <form
            onSubmit={handleSubscribe}
            className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-4"
          >
            <h3 className="text-sm font-semibold text-slate-900">
              Subscribe to WhatsApp Flood Alerts ({stationId})
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                required
                placeholder="Subscriber Name"
                value={subName}
                onChange={(e) => setSubName(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:bg-white focus:outline-none"
              />
              <input
                type="text"
                required
                placeholder="+919876543210"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:bg-white focus:outline-none"
              />
              <input
                type="number"
                step="0.05"
                min="0.1"
                max="1.0"
                value={threshold}
                onChange={(e) => setThreshold(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-2xs hover:bg-emerald-700 transition"
            >
              Subscribe to Alerts
            </button>
            {subStatus && (
              <p
                className={`text-xs font-medium ${
                  subStatus.ok ? "text-emerald-600" : "text-rose-600"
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
