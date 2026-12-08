import { useEffect, useState } from "react";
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
  const [stationRisks, setStationRisks] = useState({});
  const [stationWeather, setStationWeather] = useState({});

  useEffect(() => {
    let active = true;
    async function loadPreviewData() {
      const [fcList, risksRes] = await Promise.all([
        Promise.allSettled(
          FEATURED_STATIONS.map((s) => fetchLiveStationForecast(s.id, 3))
        ),
        fetchDistrictRisks().catch(() => null),
      ]);

      if (!active) return;

      const weatherMap = {};
      fcList.forEach((res, idx) => {
        const stId = FEATURED_STATIONS[idx].id;
        if (res.status === "fulfilled" && Array.isArray(res.value) && res.value.length > 0) {
          weatherMap[stId] = res.value[0];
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
    }
    loadPreviewData();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen w-full bg-[#162328] text-slate-100">
      {/* Clean SaaS Hero Section — Image Clearly Visible */}
      <section className="relative flex min-h-[78vh] w-full flex-col justify-between overflow-hidden px-6 py-6 sm:px-12 sm:py-8">
        <MonsoonBackdrop />

        {/* Top Navbar */}
        <header className="relative z-10 mx-auto flex w-full max-w-7xl items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 text-xs font-bold text-white shadow-sm backdrop-blur-md">
              FS
            </div>
            <span className="text-base font-bold tracking-tight text-white">
              FloodSense
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate("map")}
              className="hidden sm:inline-block rounded-full border border-white/25 bg-white/10 px-4 py-1.5 text-xs font-medium text-white backdrop-blur-md hover:bg-white/20 transition"
            >
              Risk Map
            </button>
            <button
              type="button"
              onClick={() => onNavigate("simulation")}
              className="hidden sm:inline-block rounded-full border border-white/25 bg-white/10 px-4 py-1.5 text-xs font-medium text-white backdrop-blur-md hover:bg-white/20 transition"
            >
              Simulation
            </button>
            <button
              type="button"
              onClick={() => onNavigate("overview")}
              className="rounded-full bg-white px-5 py-2 text-xs font-semibold text-slate-900 shadow-md hover:bg-slate-100 transition"
            >
              Open Dashboard →
            </button>
          </div>
        </header>

        {/* Hero Split: Left = Live Basin Snapshot | Right = Hero Copy */}
        <div className="relative z-10 mx-auto my-auto grid w-full max-w-7xl grid-cols-1 gap-8 py-12 lg:grid-cols-12 lg:items-center">
          {/* Left Side: Live Basin Snapshot */}
          <div className="lg:col-span-5 space-y-3 order-2 lg:order-1">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-white/85">
                Live Basin Snapshot
              </span>
              <span className="text-[11px] text-white/70">
                Open-Meteo + PyTorch GRU
              </span>
            </div>

            {FEATURED_STATIONS.map((st) => {
              const w = stationWeather[st.id];
              const r = stationRisks[st.id];
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onNavigate("details")}
                  className="flex w-full items-center justify-between rounded-2xl border border-white/20 bg-black/30 px-4 py-3.5 text-left backdrop-blur-xl transition hover:border-white/35 hover:bg-black/40"
                >
                  <div>
                    <p className="text-[11px] text-white/70">{st.label}</p>
                    <p className="mt-0.5 text-sm font-semibold text-white">
                      {st.city}
                    </p>
                    <p className="mt-0.5 text-[11px] text-white/75">
                      {w?.weather_condition || "Live Open-Meteo"}
                    </p>
                  </div>
                  <div className="text-right space-y-1">
                    <p className="text-xl font-light text-white">
                      {w?.temperature_mean_c != null
                        ? `${w.temperature_mean_c}°C`
                        : "—"}
                    </p>
                    {r ? (
                      <div className="flex items-center justify-end gap-2">
                        <RiskBadge probability={r.prob_24h} />
                        <span className="text-[11px] text-white/80">
                          {formatPct(r.prob_24h)}
                        </span>
                      </div>
                    ) : (
                      <span className="text-[11px] text-white/60">{st.id}</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Side: Hero Copy */}
          <div className="lg:col-span-7 lg:pl-8 order-1 lg:order-2">
            <div className="max-w-xl lg:ml-auto text-left">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-black/25 px-3.5 py-1 text-xs font-medium text-white/95 backdrop-blur-md">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    health?.ml_model_loaded ? "bg-emerald-400" : "bg-amber-400"
                  }`}
                />
                Maharashtra Flood Early Warning
              </span>

              <h1 className="mt-5 text-4xl font-bold tracking-tight text-white sm:text-6xl leading-tight drop-shadow-sm">
                Early Flood Risk
                <br />
                Intelligence.
              </h1>

              <p className="mt-4 text-sm leading-relaxed text-white/90 sm:text-base drop-shadow-xs">
                Live Open-Meteo rainfall monitoring and 24h · 48h · 72h PyTorch GRU
                forecasting across 36 Maharashtra basin stations.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate("overview")}
                  className="rounded-full bg-white px-6 py-3 text-sm font-semibold text-slate-900 shadow-lg hover:bg-slate-100 transition"
                >
                  Open Live Dashboard →
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate("map")}
                  className="rounded-full border border-white/30 bg-black/25 px-6 py-3 text-sm font-semibold text-white backdrop-blur-md hover:bg-black/40 transition"
                >
                  Explore Risk Map
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 mx-auto flex w-full max-w-7xl justify-end text-xs text-white/75">
          <span>Godavari · Krishna · Konkan Basins</span>
        </div>
      </section>

      {/* Clean Solid Section Below Hero: FloodSense Platform Modules */}
      <div className="mx-auto max-w-7xl px-6 py-12 sm:px-12 space-y-12">

        {/* FloodSense Modules Grid */}
        <section className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-white">
              FloodSense Platform Modules
            </h2>
            <p className="text-xs text-white/65">
              Select any module to open its live interactive view.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURE_CARDS.map((card) => (
              <button
                key={card.page}
                type="button"
                onClick={() => onNavigate(card.page)}
                className="group rounded-2xl border border-white/15 bg-white/5 p-5 text-left transition hover:border-white/30 hover:bg-white/10"
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-white/90">
                    {card.tag}
                  </span>
                  <span className="text-xs text-white/55 group-hover:text-white transition">
                    Open →
                  </span>
                </div>
                <h3 className="mt-3 text-base font-semibold text-white">
                  {card.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-white/70">
                  {card.desc}
                </p>
              </button>
            ))}
          </div>
        </section>

        {/* Footer */}
        <footer className="flex flex-col gap-2 border-t border-white/15 pt-6 text-xs text-white/60 sm:flex-row sm:items-center sm:justify-between">
          <p>
            FloodSense Prototype · Provisional heavy-rainfall proxy labels; follow official SDMA/IMD advisories.
          </p>
          <a
            href="http://localhost:8000/docs"
            target="_blank"
            rel="noreferrer"
            className="text-white/80 hover:underline"
          >
            FastAPI Swagger Docs →
          </a>
        </footer>
      </div>
    </div>
  );
}
