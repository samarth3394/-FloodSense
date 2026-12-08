import { useEffect, useState } from "react";
import { fetchDistrictRisks, fetchStations } from "../api/client";
import { formatPct, getRiskCategory } from "../utils/risk";
import { MonsoonBackdrop } from "./MonsoonBackdrop";
import { RiskBadge } from "./RiskBadge";

const NAV_ITEMS = [
  { id: "overview", label: "Overview Dashboard", icon: "⊞" },
  { id: "map", label: "Maharashtra Risk Map", icon: "⌖" },
  { id: "details", label: "District Risk Details", icon: "◈" },
  { id: "analytics", label: "Rainfall Analytics", icon: "∿" },
  { id: "historical", label: "Historical Data", icon: "◷" },
  { id: "simulation", label: "Scenario Simulation", icon: "⚡" },
  { id: "model", label: "Model Information", icon: "⚙" },
];

export function Layout({
  activePage,
  onNavigate,
  onSelectStation,
  health,
  children,
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  // Search state
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [stations, setStations] = useState([]);

  // Notification state
  const [notifOpen, setNotifOpen] = useState(false);
  const [riskAlerts, setRiskAlerts] = useState([]);

  useEffect(() => {
    fetchStations().then(setStations).catch(() => {});
    fetchDistrictRisks()
      .then((res) => {
        const elevated = (res?.districts || [])
          .map((d) => {
            const peakProb = Math.max(d.prob_24h, d.prob_48h, d.prob_72h);
            return { ...d, peakProb, category: getRiskCategory(peakProb) };
          })
          .filter((d) => d.category !== "Low" && d.category !== "Unknown")
          .sort((a, b) => b.peakProb - a.peakProb);
        setRiskAlerts(elevated);
      })
      .catch(() => setRiskAlerts([]));
  }, [activePage]);

  const filteredStations = searchQuery.trim()
    ? stations
        .filter((s) => {
          const q = searchQuery.toLowerCase();
          return (
            s.name.toLowerCase().includes(q) ||
            s.station_id.toLowerCase().includes(q) ||
            s.basin.toLowerCase().includes(q)
          );
        })
        .slice(0, 8)
    : stations.slice(0, 6);

  function handlePickStation(stationId) {
    setSearchOpen(false);
    setNotifOpen(false);
    setSearchQuery("");
    if (onSelectStation) {
      onSelectStation(stationId);
    } else {
      onNavigate("details");
    }
  }

  return (
    <div className="relative min-h-screen w-full text-slate-100">
      {/* Fixed Storm & Green Fields Background matching Landing Page */}
      <MonsoonBackdrop />

      <div className="relative z-10 flex min-h-screen w-full flex-col lg:flex-row">
        {/* Mobile Header */}
        <header className="flex items-center justify-between border-b border-white/15 bg-black/35 px-4 py-3 backdrop-blur-xl lg:hidden">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/20 text-xs font-bold text-white shadow-xs">
              FS
            </span>
            <span className="text-base font-bold text-white">FloodSense</span>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white"
          >
            {mobileOpen ? "Close" : "Menu"}
          </button>
        </header>

        {/* Frosted Storm-Glass Sidebar Navigation */}
        <aside
          className={`${
            mobileOpen ? "block" : "hidden"
          } w-full border-b border-white/15 bg-black/35 backdrop-blur-2xl lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:justify-between lg:border-b-0 lg:border-r`}
        >
          <div>
            <div className="hidden lg:flex items-center gap-3 border-b border-white/15 px-5 py-5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 text-xs font-bold text-white shadow-xs">
                FS
              </div>
              <div>
                <h1 className="text-base font-bold tracking-tight text-white">
                  FloodSense
                </h1>
                <p className="text-[11px] text-white/70">
                  Maharashtra Early Warning
                </p>
              </div>
            </div>

            <nav className="space-y-1 p-3">
              <button
                type="button"
                onClick={() => {
                  onNavigate("landing");
                  setMobileOpen(false);
                }}
                className="w-full rounded-xl px-3 py-2 text-left text-xs font-medium text-white/70 hover:bg-white/10 hover:text-white transition"
              >
                ← Back to Home
              </button>
              {NAV_ITEMS.map((item) => {
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onNavigate(item.id);
                      setMobileOpen(false);
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition ${
                      active
                        ? "border border-emerald-300/35 bg-emerald-400/20 text-white shadow-xs"
                        : "text-white/75 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <span className="text-xs opacity-85">{item.icon}</span>
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* System Status Footer */}
          <div className="border-t border-white/15 bg-black/20 p-4 text-xs">
            <p className="font-semibold uppercase tracking-wider text-white/50">
              System Status
            </p>
            {health ? (
              <div className="mt-2 space-y-1 text-white/85">
                <p className="font-medium text-emerald-300">API: {health.status}</p>
                <p>DB: {health.database}</p>
                <p
                  className={
                    health.ml_model_loaded
                      ? "font-medium text-emerald-300"
                      : "font-medium text-amber-300"
                  }
                >
                  GRU Model: {health.ml_model_loaded ? "Loaded" : "Not Loaded"}
                </p>
              </div>
            ) : (
              <p className="mt-2 font-medium text-amber-300">Backend offline</p>
            )}
          </div>
        </aside>

        {/* Main Content Scrolling Smoothly Over Fixed Image */}
        <main className="flex-1 bg-[#112016]/65 p-4 sm:p-6 lg:p-8 backdrop-blur-md">
          {/* Top-right Search & Risk Notification Bar */}
          <div className="relative mx-auto mb-5 flex max-w-7xl items-center justify-end gap-2.5">
            {/* Search Button + Popover */}
            <div className="relative">
              <button
                type="button"
                title="Search District or Station"
                onClick={() => {
                  setSearchOpen((prev) => !prev);
                  setNotifOpen(false);
                }}
                className={`flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-md transition ${
                  searchOpen
                    ? "border-emerald-300/50 bg-emerald-400/25 text-white"
                    : "border-white/20 bg-white/10 text-white/85 hover:bg-white/20 hover:text-white"
                }`}
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="11" cy="11" r="7" />
                  <path d="M20 20l-3.5-3.5" strokeLinecap="round" />
                </svg>
              </button>

              {searchOpen && (
                <div className="absolute right-0 z-30 mt-2 w-72 sm:w-80 rounded-2xl border border-white/20 bg-[#142319]/95 p-3 shadow-xl backdrop-blur-xl">
                  <input
                    type="text"
                    autoFocus
                    placeholder="Search district, ID, or basin..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-sm text-white placeholder-white/50 focus:border-emerald-300/60 focus:outline-none"
                  />
                  <div className="mt-2 max-h-60 overflow-y-auto divide-y divide-white/10">
                    {filteredStations.length > 0 ? (
                      filteredStations.map((st) => (
                        <button
                          key={st.station_id}
                          type="button"
                          onClick={() => handlePickStation(st.station_id)}
                          className="flex w-full items-center justify-between px-2 py-2 text-left text-xs hover:bg-white/10 rounded-lg transition"
                        >
                          <div>
                            <p className="font-semibold text-white">
                              {st.name}
                            </p>
                            <p className="text-white/60">
                              {st.station_id} • {st.basin}
                            </p>
                          </div>
                          <span className="text-emerald-300 font-medium">View →</span>
                        </button>
                      ))
                    ) : (
                      <p className="py-3 text-center text-xs text-white/60">
                        No matching stations found.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Risk Notification Bell + Popover */}
            <div className="relative">
              <button
                type="button"
                title="Risk Notifications"
                onClick={() => {
                  setNotifOpen((prev) => !prev);
                  setSearchOpen(false);
                }}
                className={`relative flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-md transition ${
                  notifOpen
                    ? "border-emerald-300/50 bg-emerald-400/25 text-white"
                    : "border-white/20 bg-white/10 text-white/85 hover:bg-white/20 hover:text-white"
                }`}
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0" strokeLinecap="round" />
                </svg>
                {riskAlerts.length > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                    {riskAlerts.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 z-30 mt-2 w-80 rounded-2xl border border-white/20 bg-[#142319]/95 p-3.5 shadow-xl backdrop-blur-xl">
                  <div className="flex items-center justify-between border-b border-white/15 pb-2">
                    <span className="text-xs font-semibold text-white">
                      Risk Notifications
                    </span>
                    <span className="text-[11px] text-white/60">
                      {riskAlerts.length} elevated
                    </span>
                  </div>

                  {riskAlerts.length > 0 ? (
                    <div className="mt-2 max-h-64 overflow-y-auto divide-y divide-white/10">
                      {riskAlerts.map((item) => (
                        <button
                          key={item.station_id}
                          type="button"
                          onClick={() => handlePickStation(item.station_id)}
                          className="flex w-full items-center justify-between py-2.5 px-1.5 text-left hover:bg-white/10 rounded-lg transition"
                        >
                          <div>
                            <p className="text-xs font-semibold text-white">
                              {item.station_name} ({item.station_id})
                            </p>
                            <p className="text-[11px] text-white/65">
                              Peak probability: {formatPct(item.peakProb)}
                            </p>
                          </div>
                          <RiskBadge category={item.category} />
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="py-4 text-center text-xs text-white/65">
                      All 36 stations are currently at Low risk. No active alerts.
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
