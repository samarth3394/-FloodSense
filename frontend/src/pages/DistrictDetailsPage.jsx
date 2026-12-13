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
  fetchAlertHistory,
  fetchDistrictRisk,
  fetchLiveStationForecast,
  fetchStations,
  fetchSubscriptions,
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
  const [subscriptions, setSubscriptions] = useState([]);
  const [alertHistory, setAlertHistory] = useState([]);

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

    const [riskRes, fcRes, subsRes, histRes] = await Promise.allSettled([
      fetchDistrictRisk(stationId),
      fetchLiveStationForecast(stationId, 7),
      fetchSubscriptions(),
      fetchAlertHistory(stationId, 10),
    ]);

    if (subsRes.status === "fulfilled" && Array.isArray(subsRes.value)) {
      setSubscriptions(
        subsRes.value.filter(
          (s) => !s.station_id || s.station_id === stationId
        )
      );
    }
    if (histRes.status === "fulfilled" && Array.isArray(histRes.value)) {
      setAlertHistory(histRes.value);
    }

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
      await loadStationDetails();
    } catch (err) {
      setSubStatus({ ok: false, text: err.message });
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-white">
          District Risk Details
        </h2>
        <p className="text-sm text-white/70">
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
                <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
                  {[
                    { label: "24-Hour Horizon", short: "24h", prob: risk.prob_24h },
                    { label: "48-Hour Horizon", short: "48h", prob: risk.prob_48h },
                    { label: "72-Hour Horizon", short: "72h", prob: risk.prob_72h },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-2xl border border-emerald-300/20 bg-[#102418]/80 p-3 sm:p-5 backdrop-blur-md"
                    >
                      <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-white/65">
                          <span className="sm:hidden">{item.short}</span>
                          <span className="hidden sm:inline">{item.label}</span>
                        </span>
                        <RiskBadge probability={item.prob} />
                      </div>
                      <p className="mt-2 text-xl font-bold text-white sm:mt-3 sm:text-3xl">
                        {formatPct(item.prob)}
                      </p>
                      <p className="mt-1 hidden text-xs text-white/65 sm:block">
                        As of {risk.as_of_date} • {risk.station_name}
                      </p>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-white/60">{risk.disclaimer}</p>
              </div>
            )
          )}

          <div className="rounded-2xl border border-white/15 bg-white/[0.08] p-5 backdrop-blur-md">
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
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.12)" />
                    <XAxis dataKey="date" stroke="rgba(255,255,255,0.65)" fontSize={12} />
                    <YAxis stroke="rgba(255,255,255,0.65)" fontSize={12} unit=" mm" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "rgba(15, 27, 21, 0.92)",
                        borderColor: "rgba(255,255,255,0.2)",
                        borderRadius: "12px",
                        color: "#ffffff",
                      }}
                    />
                    <Bar
                      dataKey="precipitation_mm"
                      name="Precipitation (mm)"
                      fill="#34d399"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <form
            onSubmit={handleSubscribe}
            className="rounded-2xl border border-white/15 bg-white/[0.08] p-5 backdrop-blur-md space-y-4"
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
                className="rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-sm text-white placeholder-white/50 focus:border-emerald-300/60 focus:outline-none"
              />
              <input
                type="text"
                required
                placeholder="+919876543210"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                className="rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-sm text-white placeholder-white/50 focus:border-emerald-300/60 focus:outline-none"
              />
              <input
                type="number"
                step="0.05"
                min="0.1"
                max="1.0"
                value={threshold}
                onChange={(e) => setThreshold(e.target.value)}
                className="rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-sm text-white focus:border-emerald-300/60 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 shadow-sm hover:bg-emerald-400 transition"
            >
              Subscribe to Alerts
            </button>
            {subStatus && (
              <p
                className={`text-xs font-medium ${
                  subStatus.ok ? "text-emerald-300" : "text-rose-300"
                }`}
              >
                {subStatus.text}
              </p>
            )}
          </form>

          {/* SaaS Operator View: Active Subscribers & Alert History */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-white/15 bg-white/[0.08] p-5 backdrop-blur-md">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">
                  Active Subscribers ({subscriptions.length})
                </h3>
                <span className="text-xs text-white/55">{stationId}</span>
              </div>
              {subscriptions.length > 0 ? (
                <div className="mt-3 divide-y divide-white/10 text-xs">
                  {subscriptions.map((s) => (
                    <div key={s.id} className="flex items-center justify-between py-2.5">
                      <div>
                        <p className="font-semibold text-white">{s.subscriber_name}</p>
                        <p className="text-white/60">{s.whatsapp_number}</p>
                      </div>
                      <span className="rounded-full border border-emerald-300/25 bg-emerald-400/15 px-2.5 py-0.5 text-emerald-200">
                        ≥{Math.round(s.risk_threshold * 100)}%
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-xs text-white/60">
                  No active subscribers for this station yet.
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-white/15 bg-white/[0.08] p-5 backdrop-blur-md">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">
                  Recent Alert History ({alertHistory.length})
                </h3>
                <span className="text-xs text-white/55">Twilio / Sandbox</span>
              </div>
              {alertHistory.length > 0 ? (
                <div className="mt-3 divide-y divide-white/10 text-xs">
                  {alertHistory.map((h) => (
                    <div key={h.id} className="flex items-center justify-between py-2.5">
                      <div>
                        <p className="font-semibold text-white">
                          {h.horizon} • {h.risk_level} ({formatPct(h.probability)})
                        </p>
                        <p className="text-white/60">
                          {new Date(h.created_at).toLocaleString()}
                        </p>
                      </div>
                      <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[11px] text-white/85">
                        {h.status}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-xs text-white/60">
                  No alerts dispatched for {stationId} yet.
                </p>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
