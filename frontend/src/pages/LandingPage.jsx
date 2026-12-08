import { useEffect, useState } from "react";
import { Area, AreaChart, ResponsiveContainer, Tooltip } from "recharts";
import {
  fetchDistrictRisks,
  fetchLiveStationForecast,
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

export function LandingPage({ onNavigate, health }) {
  const [selectedPreviewId, setSelectedPreviewId] = useState("MH-KRI-01");
  const [forecastByStation, setForecastByStation] = useState({});
  const [stationRisks, setStationRisks] = useState({});
  const [stationWeather, setStationWeather] = useState({});

  useEffect(() => {
    let active = true;
    async function loadPreviewData() {
      const [fcList, risksRes] = await Promise.all([
        Promise.allSettled(
          FEATURED_STATIONS.map((s) => fetchLiveStationForecast(s.id, 6))
        ),
        fetchDistrictRisks().catch(() => null),
      ]);

      if (!active) return;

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
      setStationWeather(weatherMap);
      setForecastByStation(fcMap);

      if (risksRes?.districts) {
        const rMap = {};
        risksRes.districts.forEach((d) => {
          rMap[d.station_id] = d;
        });
        setStationRisks(rMap);
      }
    }
    loadPreviewData();
    return () => {
      active = false;
    };
  }, []);

  const selectedStationMeta =
    FEATURED_STATIONS.find((s) => s.id === selectedPreviewId) ||
    FEATURED_STATIONS[1];
  const heroWeather = stationWeather[selectedPreviewId];
  const heroRisk = stationRisks[selectedPreviewId];
  const forecast = forecastByStation[selectedPreviewId] || [];

  return (
    <div className="min-h-screen w-full bg-[#132217] text-slate-100">
      {/* Full-Screen Hero Without Sidebar (Info Only) */}
      <section className="relative flex min-h-screen w-full flex-col overflow-hidden">
        <MonsoonBackdrop />

        {/* Main Hero Content Area */}
        <div className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 flex-col justify-between p-6 sm:p-10">
          {/* Top Header */}
          <header className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 text-xs font-bold text-white shadow-sm backdrop-blur-md">
                FS
              </div>
              <div>
                <p className="text-xs text-white/75">Welcome</p>
                <p className="text-sm font-semibold text-white">
                  FloodSense Maharashtra
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                title="Scenario Simulation"
                onClick={() => onNavigate("simulation")}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/10 text-sm text-white backdrop-blur-md hover:bg-white/20 transition"
              >
                +
              </button>
              <button
                type="button"
                title="Explore Risk Map"
                onClick={() => onNavigate("map")}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white backdrop-blur-md hover:bg-white/20 transition"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="11" cy="11" r="7" />
                  <path d="M20 20l-3.5-3.5" strokeLinecap="round" />
                </svg>
              </button>
              <button
                type="button"
                title="District Alerts"
                onClick={() => onNavigate("details")}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white backdrop-blur-md hover:bg-white/20 transition"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0" strokeLinecap="round" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => onNavigate("overview")}
                className="flex h-9 items-center gap-2 rounded-full border border-white/25 bg-white/20 px-3.5 text-xs font-semibold text-white backdrop-blur-md hover:bg-white/30 transition"
              >
                <span>Dashboard</span>
              </button>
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
                    className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3.5 text-left backdrop-blur-xl transition ${
                      isSelected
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

      {/* Cohesive Deep Forest-Glass Modules Section Below Hero */}
      <div
        className="w-full"
        style={{
          background:
            "linear-gradient(180deg, #132217 0%, #16281c 48%, #0f1b15 100%)",
        }}
      >
      <div className="mx-auto max-w-7xl px-6 py-14 sm:px-12 space-y-10">
        <section className="space-y-5">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-xl font-semibold text-white">
                FloodSense Platform Modules
              </h2>
              <p className="text-xs text-emerald-100/70">
                Select any module to open its live interactive view.
              </p>
            </div>
            <span className="text-xs text-emerald-100/60">
              36 Stations · PyTorch GRU · Twilio WhatsApp · APScheduler
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURE_CARDS.map((card) => (
              <button
                key={card.page}
                type="button"
                onClick={() => onNavigate(card.page)}
                className="group rounded-2xl border border-emerald-200/15 bg-white/[0.06] p-5 text-left backdrop-blur-md transition hover:border-emerald-300/35 hover:bg-white/[0.11]"
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-full border border-emerald-300/25 bg-emerald-400/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-200">
                    {card.tag}
                  </span>
                  <span className="text-xs text-emerald-100/60 group-hover:text-emerald-200 transition">
                    Open →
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
    </div>
  );
}
