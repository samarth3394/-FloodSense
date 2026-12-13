import { useEffect, useState } from "react";
import { Area, AreaChart, ResponsiveContainer, Tooltip } from "recharts";
import {
  fetchDistrictRisks,
  fetchLiveStationForecast,
  fetchStations,
  subscribeToAlerts,
  unsubscribeFromAlerts,
} from "../api/client";
import { MonsoonBackdrop } from "../components/MonsoonBackdrop";
import { formatPct } from "../utils/risk";

const FEATURED_STATIONS = [
  { id: "MH-GOD-01", label: "Godavari Basin", city: "Nashik" },
  { id: "MH-KRI-01", label: "Krishna Basin", city: "Mahabaleshwar" },
  { id: "MH-KON-01", label: "Konkan Basin", city: "Mumbai Colaba" },
];

const FEATURE_CARDS = [
  {
    page: "overview",
    title: "Overview Dashboard",
    desc: "Live 36-station monitoring table, KPI summary, and one-click Open-Meteo & APScheduler controls.",
    tag: "Live Feed",
  },
  {
    page: "map",
    title: "Maharashtra Risk Map",
    desc: "Interactive Leaflet map colored by Low, Medium, High, and Severe GRU risk across 24h / 48h / 72h.",
    tag: "Leaflet GIS",
  },
  {
    page: "details",
    title: "District Risk Details",
    desc: "Station-level 24h, 48h, and 72h probabilities, 7-day forecast chart, and WhatsApp alert signup.",
    tag: "Multi-Horizon",
  },
  {
    page: "analytics",
    title: "Rainfall Analytics",
    desc: "Recharts precipitation timelines and station-by-station cumulative rainfall comparisons.",
    tag: "Recharts",
  },
  {
    page: "simulation",
    title: "Scenario Simulation",
    desc: "What-if rainfall multiplier and override stress testing powered by the trained PyTorch GRU.",
    tag: "What-If",
  },
  {
    page: "model",
    title: "Model & Evaluation",
    desc: "PyTorch GRU architecture, 16 engineered features, Precision/Recall/F1/Brier metrics & proxy notice.",
    tag: "PyTorch GRU",
  },
];

function weatherIcon(code) {
  if (code == null) return "☁";
  if (code === 0 || code === 1) return "☀";
  if (code >= 61 && code <= 82) return "🌧";
  if (code >= 95) return "⛈";
  return "☁";
}

export function LandingPage({ onNavigate, health, user, onLogout }) {
  const [selectedPreviewId, setSelectedPreviewId] = useState("MH-KRI-01");
  const [forecastByStation, setForecastByStation] = useState({});
  const [stationRisks, setStationRisks] = useState({});
  const [stationWeather, setStationWeather] = useState({});
  const [allStations, setAllStations] = useState([]);

  // Public SaaS Alert Subscription Modal state
  const [alertModalOpen, setAlertModalOpen] = useState(false);
  const [alertTab, setAlertTab] = useState("subscribe");
  const [subName, setSubName] = useState("");
  const [subPhone, setSubPhone] = useState("");
  const [subStationId, setSubStationId] = useState("MH-GOD-01");
  const [subThreshold, setSubThreshold] = useState(0.6);
  const [subSubmitting, setSubSubmitting] = useState(false);
  const [subFeedback, setSubFeedback] = useState(null);

  useEffect(() => {
    let active = true;
    async function loadPreviewData() {
      const [fcList, risksRes, stList] = await Promise.all([
        Promise.allSettled(
          FEATURED_STATIONS.map((s) => fetchLiveStationForecast(s.id, 6))
        ),
        fetchDistrictRisks().catch(() => null),
        fetchStations().catch(() => []),
      ]);

      if (!active) return;
      if (Array.isArray(stList)) setAllStations(stList);

      const weatherMap = {};
      const fcMap = {};
      fcList.forEach((res, idx) => {
        const stId = FEATURED_STATIONS[idx].id;
        if (
          res.status === "fulfilled" &&
          Array.isArray(res.value) &&
          res.value.length > 0
        ) {
          weatherMap[stId] = res.value[0];
          fcMap[stId] = res.value.slice(0, 6).map((d) => ({
            day: new Date(d.date).toLocaleDateString("en-US", {
              weekday: "long",
            }),
            shortDay: new Date(d.date).toLocaleDateString("en-US", {
              weekday: "short",
            }),
            date: d.date,
            temp:
              d.temperature_mean_c != null
                ? Math.round(d.temperature_mean_c)
                : null,
            rain: d.precipitation_mm,
            icon: weatherIcon(d.weather_code),
          }));
        }
      });
      if (Object.keys(weatherMap).length > 0) {
        setStationWeather(weatherMap);
        setForecastByStation(fcMap);
      }

      if (risksRes?.districts) {
        const rMap = {};
        risksRes.districts.forEach((d) => {
          rMap[d.station_id] = d;
        });
        setStationRisks(rMap);
      }

      return Object.keys(weatherMap).length > 0 && Boolean(risksRes?.districts?.length);
    }

    let retryTimer;
    async function loadWithRetry(attempt = 0) {
      const ok = await loadPreviewData();
      if (!ok && active && attempt < 6) {
        retryTimer = setTimeout(() => loadWithRetry(attempt + 1), 6000);
      }
    }

    loadWithRetry(0);
    return () => {
      active = false;
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, []);

  const selectedStationMeta =
    FEATURED_STATIONS.find((s) => s.id === selectedPreviewId) ||
    FEATURED_STATIONS[1];
  const heroWeather = stationWeather[selectedPreviewId];
  const heroRisk = stationRisks[selectedPreviewId];
  const forecast = forecastByStation[selectedPreviewId] || [];

  async function handlePublicSubscribe(e) {
    e.preventDefault();
    setSubSubmitting(true);
    setSubFeedback(null);
    try {
      const res = await subscribeToAlerts({
        subscriber_name: subName,
        whatsapp_number: subPhone,
        station_id: subStationId,
        risk_threshold: Number(subThreshold),
      });
      setSubFeedback({
        ok: true,
        text: `Subscribed ${res.subscriber_name} (${res.whatsapp_number}) for ${res.station_id} at ≥${Math.round(res.risk_threshold * 100)}% risk.`,
      });
      setSubName("");
      setSubPhone("");
    } catch (err) {
      setSubFeedback({ ok: false, text: err.message });
    } finally {
      setSubSubmitting(false);
    }
  }

  async function handlePublicUnsubscribe(e) {
    e.preventDefault();
    setSubSubmitting(true);
    setSubFeedback(null);
    try {
      const res = await unsubscribeFromAlerts({
        whatsapp_number: subPhone,
      });
      setSubFeedback({
        ok: true,
        text: `Unsubscribed ${res.deactivated_count} active alert(s) for ${subPhone}.`,
      });
      setSubPhone("");
    } catch (err) {
      setSubFeedback({ ok: false, text: err.message });
    } finally {
      setSubSubmitting(false);
    }
  }

  return (
    <div className="relative min-h-screen w-full text-slate-100">
      {/* Fixed Hero Background Image (does not scroll) */}
      <MonsoonBackdrop />

      {/* Full-Screen Hero Section (scrolls over fixed image) */}
      <section className="relative z-10 flex min-h-screen w-full flex-col">

        {/* Main Hero Content Area */}
        <div className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 flex-col justify-between p-4 sm:p-10">
          {/* Top Header */}
          <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/20 text-xs font-bold text-white shadow-sm backdrop-blur-md">
                FS
              </div>
              <div>
                <p className="text-xs text-white/75">Welcome</p>
                <p className="text-sm font-semibold text-white">
                  FloodSense Maharashtra
                </p>
              </div>
            </div>

            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setSubFeedback(null);
                  setAlertModalOpen(true);
                }}
                className="flex h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-300/40 bg-emerald-400/20 px-3.5 text-xs font-semibold text-white backdrop-blur-md hover:bg-emerald-400/30 active:scale-95 transition sm:h-9 sm:flex-initial sm:px-4"
              >
                <span>Get WhatsApp Alerts</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onNavigate(
                    user ? (user.role === "admin" ? "overview" : "map") : "auth"
                  )
                }
                className="flex h-10 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-white/25 bg-white/20 px-3.5 text-xs font-semibold text-white backdrop-blur-md hover:bg-white/30 active:scale-95 transition sm:h-9 sm:flex-initial sm:px-4"
              >
                <span>
                  {user
                    ? user.role === "admin"
                      ? "Officer Dashboard"
                      : "Citizen Portal"
                    : "Login / Portal"}
                </span>
              </button>
              {user && (
                <button
                  type="button"
                  onClick={onLogout}
                  className="flex h-10 items-center justify-center whitespace-nowrap rounded-full border border-rose-300/35 bg-rose-500/15 px-3.5 text-xs font-semibold text-rose-100 backdrop-blur-md hover:bg-rose-500/25 active:scale-95 transition sm:h-9"
                >
                  Logout
                </button>
              )}
            </div>
          </header>

          {/* Center Split: Left Weather Forecast + Wave | Right Glass Cards */}
          <div className="my-auto grid grid-cols-1 gap-8 py-6 lg:grid-cols-12 lg:items-end">
            {/* Left-Center Hero */}
            <div className="lg:col-span-8 flex flex-col justify-between space-y-8">
              <div>
                <span className="inline-block rounded-full border border-white/20 bg-white/15 px-3.5 py-1 text-xs font-medium text-white backdrop-blur-md">
                  {health?.ml_model_loaded
                    ? "Weather & Flood Forecast"
                    : "Maharashtra Early Warning"}
                </span>

                <h1 className="mt-4 text-4xl font-semibold tracking-tight text-white sm:text-5xl leading-tight">
                  Monsoon
                  <br />
                  with Heavy Rain Risk
                </h1>

                <p className="mt-3 max-w-md text-xs sm:text-sm leading-relaxed text-white/80">
                  Real-time Open-Meteo rainfall monitoring across 36 stations in
                  Godavari, Krishna &amp; Konkan basins with 24h, 48h &amp; 72h PyTorch
                  GRU flood-proxy risk forecasting.
                </p>
              </div>

              {/* 6-Day Temperature Icons + Smooth White Wave + Day Names */}
              <div className="space-y-3 pt-2">
                {forecast.length > 0 && (
                  <div className="grid grid-cols-6 gap-2 text-center">
                    {forecast.map((d) => (
                      <div key={d.date} className="flex items-center justify-center gap-1.5">
                        <span className="text-xl sm:text-2xl font-light text-white">
                          {d.temp != null ? `${d.temp}°` : "—"}
                        </span>
                        <span className="text-sm text-white/85">{d.icon}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="h-28 w-full">
                  {forecast.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={forecast}>
                        <defs>
                          <linearGradient id="refWave" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#ffffff" stopOpacity={0.35} />
                            <stop offset="100%" stopColor="#ffffff" stopOpacity={0.0} />
                          </linearGradient>
                        </defs>
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "rgba(15, 23, 42, 0.85)",
                            borderColor: "rgba(255,255,255,0.2)",
                            borderRadius: "10px",
                            color: "#fff",
                            fontSize: "12px",
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="temp"
                          name="Temp (°C)"
                          stroke="#ffffff"
                          strokeWidth={2}
                          fill="url(#refWave)"
                          dot={{ r: 3, fill: "#ffffff", strokeWidth: 0 }}
                          activeDot={{ r: 5, fill: "#ffffff" }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="flex h-full items-center justify-center text-xs text-white/60">
                      Syncing live 6-day Open-Meteo curve...
                    </div>
                  )}
                </div>

                {forecast.length > 0 && (
                  <div className="grid grid-cols-6 gap-2 text-center text-xs text-white/85">
                    {forecast.map((d, idx) => (
                      <span
                        key={d.date}
                        className={idx === 0 ? "font-semibold text-white" : "text-white/75"}
                      >
                        {d.day}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Right Frosted Glass Cards Stack (Preview only — stays on Landing Page) */}
            <div className="lg:col-span-4 space-y-3">
              {/* Large Top Location Card */}
              <div className="rounded-2xl border border-white/25 bg-white/15 p-5 backdrop-blur-xl">
                <div className="flex items-center gap-1.5 text-xs text-white/90">
                  <span>📍</span>
                  <span className="font-medium">
                    {selectedStationMeta.city} ({selectedStationMeta.label.replace(" Basin", "")})
                  </span>
                </div>

                <div className="mt-3">
                  <span className="text-5xl font-normal tracking-tight text-white">
                    {heroWeather?.temperature_mean_c != null
                      ? `${heroWeather.temperature_mean_c}°C`
                      : "—"}
                  </span>
                </div>

                <div className="mt-4 flex items-center justify-between text-[11px] text-white/85">
                  <span>
                    Rain:{" "}
                    {heroWeather?.precipitation_mm != null
                      ? `${heroWeather.precipitation_mm} mm`
                      : "—"}
                  </span>
                  <span>
                    24h Risk: {heroRisk ? formatPct(heroRisk.prob_24h) : "—"}
                  </span>
                  <span>{heroWeather?.weather_condition || "Live"}</span>
                </div>
              </div>

              {/* 3 Stacked Basin Cards (click switches hero preview only) */}
              {FEATURED_STATIONS.map((st) => {
                const w = stationWeather[st.id];
                const r = stationRisks[st.id];
                const isSelected = st.id === selectedPreviewId;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setSelectedPreviewId(st.id)}
                    className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3.5 text-left backdrop-blur-xl transition ${isSelected
                        ? "border-white/40 bg-white/25"
                        : "border-white/20 bg-white/15 hover:bg-white/20"
                      }`}
                  >
                    <div>
                      <p className="text-[11px] text-white/75">{st.label}</p>
                      <p className="text-sm font-semibold text-white">
                        {st.city}
                      </p>
                      <p className="text-[11px] text-white/80">
                        {w?.weather_condition || "Open-Meteo Live"}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-2xl font-light text-white">
                        {w?.temperature_mean_c != null
                          ? `${Math.round(w.temperature_mean_c)}°`
                          : "—"}
                      </p>
                      {r && (
                        <p className="text-[10px] text-emerald-200">
                          24h: {formatPct(r.prob_24h)}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Translucent Frosted Modules Section Scrolling Over Fixed Image */}
      <div className="relative z-10 w-full border-t border-white/15 bg-[#112016]/75 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-12 sm:py-14 space-y-10">
          <section className="space-y-5">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-xl font-semibold text-white">
                  FloodSense Platform Modules
                </h2>
                <p className="text-xs text-emerald-100/70">
                  Core capabilities powering FloodSense across Maharashtra.
                </p>
              </div>
              <span className="text-xs text-emerald-100/60">
                36 Stations · PyTorch GRU · Twilio WhatsApp · APScheduler
              </span>
            </div>

            <div className="flex gap-3.5 overflow-x-auto pb-3 snap-x snap-mandatory -mx-4 px-4 sm:mx-0 sm:px-0 sm:pb-0 sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible lg:grid-cols-3">
              {FEATURE_CARDS.map((card) => (
                <button
                  key={card.page}
                  type="button"
                  onClick={() => onNavigate(card.page)}
                  className="min-w-[80vw] max-w-[82vw] shrink-0 snap-start sm:min-w-0 sm:max-w-none rounded-2xl border border-emerald-200/15 bg-white/[0.06] p-5 text-left backdrop-blur-md hover:bg-white/[0.1] active:scale-[0.98] transition"
                >
                  <div>
                    <span className="rounded-full border border-emerald-300/25 bg-emerald-400/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-200">
                      {card.tag}
                    </span>
                  </div>
                  <h3 className="mt-3 text-base font-semibold text-white">
                    {card.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-emerald-50/75">
                    {card.desc}
                  </p>
                </button>
              ))}
            </div>
          </section>

          <footer className="flex flex-col gap-2 border-t border-emerald-200/15 pt-6 text-xs text-emerald-100/60 sm:flex-row sm:items-center sm:justify-between">
            <p>
              FloodSense Prototype · Provisional heavy-rainfall proxy labels; follow official SDMA/IMD advisories.
            </p>
            <a
              href="http://localhost:8000/docs"
              target="_blank"
              rel="noreferrer"
              className="text-emerald-200 hover:underline"
            >
              FastAPI Swagger Docs →
            </a>
          </footer>
        </div>
      </div>

      {/* Public SaaS WhatsApp Alert Subscription Modal */}
      {alertModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-white/20 bg-[#142319] p-6 text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/15 pb-3">
              <div>
                <h3 className="text-base font-bold">WhatsApp Flood Alerts</h3>
                <p className="text-xs text-white/65">
                  Subscribe your mobile number for district risk updates
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAlertModalOpen(false)}
                className="rounded-lg px-2 py-1 text-xs text-white/70 hover:bg-white/10 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setAlertTab("subscribe");
                  setSubFeedback(null);
                }}
                className={`flex-1 rounded-xl py-2 text-xs font-semibold transition ${alertTab === "subscribe"
                    ? "bg-emerald-500 text-slate-950"
                    : "bg-white/10 text-white/75 hover:bg-white/15"
                  }`}
              >
                Subscribe
              </button>
              <button
                type="button"
                onClick={() => {
                  setAlertTab("unsubscribe");
                  setSubFeedback(null);
                }}
                className={`flex-1 rounded-xl py-2 text-xs font-semibold transition ${alertTab === "unsubscribe"
                    ? "bg-rose-500 text-white"
                    : "bg-white/10 text-white/75 hover:bg-white/15"
                  }`}
              >
                Unsubscribe
              </button>
            </div>

            {alertTab === "subscribe" ? (
              <form onSubmit={handlePublicSubscribe} className="mt-4 space-y-3">
                <div>
                  <label className="block text-xs text-white/70 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Rajesh Patil"
                    value={subName}
                    onChange={(e) => setSubName(e.target.value)}
                    className="w-full rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-sm text-white placeholder-white/40 focus:border-emerald-300/60 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-white/70 mb-1">WhatsApp Number</label>
                  <input
                    type="text"
                    required
                    placeholder="+919876543210"
                    value={subPhone}
                    onChange={(e) => setSubPhone(e.target.value)}
                    className="w-full rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-sm text-white placeholder-white/40 focus:border-emerald-300/60 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-white/70 mb-1">District / Station</label>
                  <select
                    value={subStationId}
                    onChange={(e) => setSubStationId(e.target.value)}
                    className="w-full rounded-xl border border-white/20 bg-[#1a2e21] px-3 py-2 text-sm text-white focus:border-emerald-300/60 focus:outline-none"
                  >
                    {(allStations.length > 0
                      ? allStations
                      : FEATURED_STATIONS.map((s) => ({
                        station_id: s.id,
                        name: s.city,
                        basin: s.label.replace(" Basin", ""),
                      }))
                    ).map((s) => (
                      <option key={s.station_id} value={s.station_id}>
                        {s.name} ({s.station_id}) — {s.basin}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-white/70 mb-1">
                    Alert Threshold
                  </label>
                  <select
                    value={subThreshold}
                    onChange={(e) => setSubThreshold(e.target.value)}
                    className="w-full rounded-xl border border-white/20 bg-[#1a2e21] px-3 py-2 text-sm text-white focus:border-emerald-300/60 focus:outline-none"
                  >
                    <option value={0.35}>Medium Risk (≥ 35%)</option>
                    <option value={0.6}>High Risk (≥ 60%)</option>
                    <option value={0.8}>Severe Risk (≥ 80%)</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={subSubmitting}
                  className="w-full rounded-xl bg-emerald-500 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 transition"
                >
                  {subSubmitting ? "Subscribing..." : "Subscribe to WhatsApp Alerts"}
                </button>
              </form>
            ) : (
              <form onSubmit={handlePublicUnsubscribe} className="mt-4 space-y-3">
                <div>
                  <label className="block text-xs text-white/70 mb-1">
                    Registered WhatsApp Number
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="+919876543210"
                    value={subPhone}
                    onChange={(e) => setSubPhone(e.target.value)}
                    className="w-full rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-sm text-white placeholder-white/40 focus:border-emerald-300/60 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={subSubmitting}
                  className="w-full rounded-xl bg-rose-500 py-2.5 text-sm font-semibold text-white hover:bg-rose-400 disabled:opacity-50 transition"
                >
                  {subSubmitting ? "Processing..." : "Unsubscribe"}
                </button>
              </form>
            )}

            {subFeedback && (
              <p
                className={`mt-3 rounded-xl px-3 py-2 text-xs font-medium ${subFeedback.ok
                    ? "bg-emerald-400/15 text-emerald-200 border border-emerald-300/30"
                    : "bg-rose-500/20 text-rose-200 border border-rose-400/30"
                  }`}
              >
                {subFeedback.text}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
