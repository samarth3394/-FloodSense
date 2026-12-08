import { useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from "recharts";
import {
  fetchDistrictRisks,
  fetchLiveStationForecast,
} from "../api/client";
import { MonsoonBackdrop } from "../components/MonsoonBackdrop";
import { RiskBadge } from "../components/RiskBadge";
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

export function LandingPage({ onNavigate, health }) {
  const [forecast, setForecast] = useState([]);
  const [stationRisks, setStationRisks] = useState({});
  const [stationWeather, setStationWeather] = useState({});
  const [loadingLive, setLoadingLive] = useState(true);

  useEffect(() => {
    let active = true;
    async function loadPreviewData() {
      setLoadingLive(true);
      try {
        const [fcList, risksRes] = await Promise.all([
          Promise.allSettled(
            FEATURED_STATIONS.map((s) => fetchLiveStationForecast(s.id, 7))
          ),
          fetchDistrictRisks().catch(() => null),
        ]);

        if (!active) return;

        const weatherMap = {};
        fcList.forEach((res, idx) => {
          const stId = FEATURED_STATIONS[idx].id;
          if (res.status === "fulfilled" && Array.isArray(res.value) && res.value.length > 0) {
            weatherMap[stId] = res.value[0];
            if (stId === "MH-KRI-01") {
              setForecast(
                res.value.map((d) => ({
                  day: new Date(d.date).toLocaleDateString("en-US", {
                    weekday: "short",
                  }),
                  date: d.date,
                  temp: d.temperature_mean_c,
                  rain: d.precipitation_mm,
                }))
              );
            }
          }
        });
        setStationWeather(weatherMap);

        if (risksRes?.districts) {
          const rMap = {};
          risksRes.districts.forEach((d) => {
            rMap[d.station_id] = d;
          });
          setStationRisks(rMap);
        }
      } finally {
        if (active) setLoadingLive(false);
      }
    }
    loadPreviewData();
    return () => {
      active = false;
    };
  }, []);

  const heroWeather = stationWeather["MH-KRI-01"];
  const heroRisk = stationRisks["MH-KRI-01"];

  return (
    <div className="min-h-screen w-full bg-[#162328] text-slate-100">
      <div className="flex min-h-screen w-full flex-col lg:flex-row">
        {/* Left Frosted Icon Rail */}
        <aside className="flex lg:w-16 lg:flex-col items-center justify-between border-b lg:border-b-0 lg:border-r border-white/15 bg-white/5 px-4 py-3 lg:py-6 backdrop-blur-xl">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 text-xs font-bold text-white shadow-sm">
                FS
              </div>

              <div className="flex lg:flex-col items-center gap-2">
                {[
                  { id: "overview", label: "Overview", icon: "⊞" },
                  { id: "map", label: "Risk Map", icon: "⌖" },
                  { id: "details", label: "Districts", icon: "◈" },
                  { id: "analytics", label: "Analytics", icon: "∿" },
                  { id: "simulation", label: "Simulate", icon: "⚡" },
                  { id: "model", label: "Model", icon: "⚙" },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    title={item.label}
                    onClick={() => onNavigate(item.id)}
                    className="flex h-9 w-9 items-center justify-center rounded-xl text-sm text-white/75 hover:bg-white/20 hover:text-white transition"
                  >
                    {item.icon}
                  </button>
                ))}
              </div>

              <button
                type="button"
                title="Open Dashboard"
                onClick={() => onNavigate("overview")}
                className="hidden lg:flex h-9 w-9 items-center justify-center rounded-xl text-sm text-white/75 hover:bg-white/20 hover:text-white transition"
              >
                →
              </button>
            </aside>

            {/* Main Full-Screen Content */}
            <div className="flex-1">
              {/* Hero Section with Background Image ONLY here */}
              <section className="relative overflow-hidden p-6 sm:p-10">
                <MonsoonBackdrop />
                <div className="relative z-10">
              {/* Top Bar */}
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-white/70">Welcome to</p>
                  <p className="text-sm font-semibold text-white">
                    FloodSense Maharashtra
                  </p>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onNavigate("map")}
                    className="rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-md hover:bg-white/20 transition"
                  >
                    Risk Map
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate("simulation")}
                    className="rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-md hover:bg-white/20 transition"
                  >
                    Simulation
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate("overview")}
                    className="rounded-full bg-white/90 px-4 py-1.5 text-xs font-semibold text-slate-900 shadow-sm hover:bg-white transition"
                  >
                    Open Dashboard →
                  </button>
                </div>
              </div>

              {/* Hero Split: Left Forecast Wave + Right Stacked Basin Cards */}
              <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-end">
                {/* Left Hero Copy & Live 7-Day Wave */}
                <div className="lg:col-span-7 space-y-6">
                  <div>
                    <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium text-white/90 backdrop-blur-md">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          health?.ml_model_loaded
                            ? "bg-emerald-400"
                            : "bg-amber-400"
                        }`}
                      />
                      {health?.ml_model_loaded
                        ? "Live PyTorch GRU + Open-Meteo"
                        : "Maharashtra Flood Early Warning"}
                    </span>

                    <h1 className="mt-4 text-3xl font-bold tracking-tight text-white sm:text-5xl leading-tight">
                      Monsoon Risk
                      <br />
                      with Live Forecasting
                    </h1>

                    <p className="mt-3 max-w-lg text-sm leading-relaxed text-white/80">
                      Real-time rainfall intelligence across 36 stations in the Godavari,
                      Krishna, and Konkan basins — predicting 24h, 48h, and 72h flood-proxy
                      risk with automated WhatsApp alerts.
                    </p>
                  </div>

                  {/* Live 7-Day Wave Chart (Mahabaleshwar) */}
                  <div className="rounded-2xl border border-white/15 bg-black/20 p-4 backdrop-blur-md">
                    <div className="flex items-center justify-between text-xs text-white/75 mb-2">
                      <span>7-Day Live Open-Meteo Trend (Mahabaleshwar)</span>
                      <span>
                        {loadingLive
                          ? "Syncing..."
                          : forecast.length > 0
                          ? "Live"
                          : "Offline"}
                      </span>
                    </div>
                    {forecast.length > 0 ? (
                      <div className="h-32 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={forecast}>
                            <defs>
                              <linearGradient id="glassWave" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#ffffff" stopOpacity={0.45} />
                                <stop offset="95%" stopColor="#ffffff" stopOpacity={0.02} />
                              </linearGradient>
                            </defs>
                            <XAxis
                              dataKey="day"
                              stroke="rgba(255,255,255,0.65)"
                              fontSize={11}
                              tickLine={false}
                              axisLine={false}
                            />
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
                              name="Mean Temp (°C)"
                              stroke="#ffffff"
                              strokeWidth={2}
                              fill="url(#glassWave)"
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    ) : (
                      <p className="py-6 text-center text-xs text-white/60">
                        Connect to FastAPI backend to display live 7-day Open-Meteo wave.
                      </p>
                    )}
                  </div>
                </div>

                {/* Right Stacked Frosted Glass Basin Cards */}
                <div className="lg:col-span-5 space-y-3">
                  {/* Primary Station Card */}
                  <div
                    onClick={() => onNavigate("details")}
                    className="cursor-pointer rounded-2xl border border-white/25 bg-white/15 p-5 backdrop-blur-xl transition hover:bg-white/20"
                  >
                    <div className="flex items-center justify-between text-xs text-white/80">
                      <span>📍 Mahabaleshwar (Krishna)</span>
                      {heroRisk && <RiskBadge probability={heroRisk.prob_24h} />}
                    </div>
                    <div className="mt-3 flex items-baseline justify-between">
                      <span className="text-4xl font-light text-white">
                        {heroWeather?.temperature_mean_c != null
                          ? `${heroWeather.temperature_mean_c}°C`
                          : "—"}
                      </span>
                      <span className="text-xs text-white/80">
                        {heroWeather?.weather_condition || "Live Open-Meteo"}
                      </span>
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-white/15 pt-3 text-xs text-white/80">
                      <span>
                        Rain:{" "}
                        {heroWeather?.precipitation_mm != null
                          ? `${heroWeather.precipitation_mm} mm`
                          : "—"}
                      </span>
                      <span>
                        24h GRU Risk:{" "}
                        {heroRisk ? formatPct(heroRisk.prob_24h) : "—"}
                      </span>
                    </div>
                  </div>

                  {/* 3 Stacked Basin Cards */}
                  {FEATURED_STATIONS.map((st) => {
                    const w = stationWeather[st.id];
                    const r = stationRisks[st.id];
                    return (
                      <div
                        key={st.id}
                        onClick={() => onNavigate("details")}
                        className="cursor-pointer flex items-center justify-between rounded-2xl border border-white/20 bg-white/12 px-4 py-3 backdrop-blur-lg transition hover:bg-white/20"
                      >
                        <div>
                          <p className="text-[11px] text-white/70">{st.label}</p>
                          <p className="text-sm font-semibold text-white">
                            {st.city}
                          </p>
                          <p className="text-[11px] text-white/75">
                            {w?.weather_condition || "Open-Meteo Live"}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-xl font-light text-white">
                            {w?.temperature_mean_c != null
                              ? `${w.temperature_mean_c}°C`
                              : "—"}
                          </p>
                          {r ? (
                            <span className="text-[11px] text-emerald-200">
                              24h Risk: {formatPct(r.prob_24h)}
                            </span>
                          ) : (
                            <span className="text-[11px] text-white/60">
                              {st.id}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
                </div>
              </section>

              {/* Project Features Grid (Clean Solid Dark Slate-Teal Background) */}
              <div className="p-6 sm:p-10 space-y-10">
              <section className="space-y-4">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <h2 className="text-xl font-bold text-white">
                      FloodSense Modules &amp; Dashboard
                    </h2>
                    <p className="text-xs text-white/75">
                      Click any module below to open its live interactive view.
                    </p>
                  </div>
                  <span className="text-xs text-white/65">
                    36 Stations · PyTorch GRU · Twilio WhatsApp · APScheduler
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {FEATURE_CARDS.map((card) => (
                    <button
                      key={card.page}
                      type="button"
                      onClick={() => onNavigate(card.page)}
                      className="group rounded-2xl border border-white/20 bg-white/10 p-5 text-left backdrop-blur-xl transition hover:border-white/35 hover:bg-white/15"
                    >
                      <div className="flex items-center justify-between">
                        <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-white/90">
                          {card.tag}
                        </span>
                        <span className="text-xs text-white/60 group-hover:text-white transition">
                          Open →
                        </span>
                      </div>
                      <h3 className="mt-3 text-base font-semibold text-white">
                        {card.title}
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-white/75">
                        {card.desc}
                      </p>
                    </button>
                  ))}
                </div>
              </section>

              {/* Footer */}
              <footer className="flex flex-col gap-2 border-t border-white/15 pt-5 text-xs text-white/65 sm:flex-row sm:items-center sm:justify-between">
                <p>
                  FloodSense Prototype · Provisional heavy-rainfall proxy labels; follow official SDMA/IMD advisories.
                </p>
                <a
                  href="http://localhost:8000/docs"
                  target="_blank"
                  rel="noreferrer"
                  className="text-white/85 hover:underline"
                >
                  FastAPI Swagger Docs →
                </a>
              </footer>
              </div>
            </div>
      </div>
    </div>
  );
}
