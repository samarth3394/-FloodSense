import { useEffect, useState } from "react";
import { fetchDistrictRisks, fetchStations } from "../api/client";
import { formatPct, getRiskCategory } from "../utils/risk";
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
    <div className="min-h-screen w-full bg-slate-50 text-slate-800">
      <div className="flex min-h-screen w-full flex-col lg:flex-row">
        {/* Mobile Header */}
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-600 text-xs font-bold text-white shadow-xs">
              FS
            </span>
            <span className="text-base font-bold text-slate-900">FloodSense</span>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700"
          >
            {mobileOpen ? "Close" : "Menu"}
          </button>
        </header>

        {/* Soft White Sidebar Navigation */}
        <aside
          className={`${
            mobileOpen ? "block" : "hidden"
          } w-full border-b border-slate-200/90 bg-white lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:justify-between lg:border-b-0 lg:border-r`}
        >
          <div>
            <div className="hidden lg:flex items-center gap-3 border-b border-slate-100 px-5 py-5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-600 text-xs font-bold text-white shadow-xs">
                FS
              </div>
              <div>
                <h1 className="text-base font-bold tracking-tight text-slate-900">
                  FloodSense
                </h1>
                <p className="text-[11px] text-slate-500">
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
                className="w-full rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition"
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
                        ? "border border-sky-200/80 bg-sky-50 text-sky-700 shadow-2xs"
                        : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900"
                    }`}
                  >
                    <span className="text-xs opacity-80">{item.icon}</span>
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* System Status Footer */}
          <div className="border-t border-slate-100 bg-slate-50/60 p-4 text-xs">
            <p className="font-semibold uppercase tracking-wider text-slate-400">
              System Status
            </p>
            {health ? (
              <div className="mt-2 space-y-1 text-slate-600">
                <p className="font-medium text-emerald-600">API: {health.status}</p>
                <p>DB: {health.database}</p>
                <p
                  className={
                    health.ml_model_loaded
                      ? "font-medium text-emerald-600"
                      : "font-medium text-amber-600"
                  }
                >
                  GRU Model: {health.ml_model_loaded ? "Loaded" : "Not Loaded"}
                </p>
              </div>
            ) : (
              <p className="mt-2 font-medium text-amber-600">Backend offline</p>
            )}
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 bg-slate-50/70 p-4 sm:p-6 lg:p-8">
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
                className={`flex h-9 w-9 items-center justify-center rounded-full border shadow-2xs transition ${
                  searchOpen
                    ? "border-sky-300 bg-sky-50 text-sky-700"
                    : "border-slate-200 bg-white text-slate-600 hover:border-sky-200 hover:bg-sky-50 hover:text-sky-700"
                }`}
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="11" cy="11" r="7" />
                  <path d="M20 20l-3.5-3.5" strokeLinecap="round" />
                </svg>
              </button>

              {searchOpen && (
                <div className="absolute right-0 z-30 mt-2 w-72 sm:w-80 rounded-2xl border border-slate-200 bg-white p-3 shadow-lg">
                  <input
                    type="text"
                    autoFocus
                    placeholder="Search district, ID, or basin..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 focus:border-sky-500 focus:bg-white focus:outline-none"
                  />
                  <div className="mt-2 max-h-60 overflow-y-auto divide-y divide-slate-100">
                    {filteredStations.length > 0 ? (
                      filteredStations.map((st) => (
                        <button
                          key={st.station_id}
                          type="button"
                          onClick={() => handlePickStation(st.station_id)}
                          className="flex w-full items-center justify-between px-2 py-2 text-left text-xs hover:bg-sky-50 rounded-lg transition"
                        >
                          <div>
                            <p className="font-semibold text-slate-900">
                              {st.name}
                            </p>
                            <p className="text-slate-400">
                              {st.station_id} • {st.basin}
                            </p>
                          </div>
                          <span className="text-sky-600 font-medium">View →</span>
                        </button>
                      ))
                    ) : (
                      <p className="py-3 text-center text-xs text-slate-400">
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
                className={`relative flex h-9 w-9 items-center justify-center rounded-full border shadow-2xs transition ${
                  notifOpen
                    ? "border-sky-300 bg-sky-50 text-sky-700"
                    : "border-slate-200 bg-white text-slate-600 hover:border-sky-200 hover:bg-sky-50 hover:text-sky-700"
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
                <div className="absolute right-0 z-30 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-lg">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-xs font-semibold text-slate-900">
                      Risk Notifications
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {riskAlerts.length} elevated
                    </span>
                  </div>

                  {riskAlerts.length > 0 ? (
                    <div className="mt-2 max-h-64 overflow-y-auto divide-y divide-slate-100">
                      {riskAlerts.map((item) => (
                        <button
                          key={item.station_id}
                          type="button"
                          onClick={() => handlePickStation(item.station_id)}
                          className="flex w-full items-center justify-between py-2.5 px-1.5 text-left hover:bg-slate-50 rounded-lg transition"
                        >
                          <div>
                            <p className="text-xs font-semibold text-slate-900">
                              {item.station_name} ({item.station_id})
                            </p>
                            <p className="text-[11px] text-slate-500">
                              Peak probability: {formatPct(item.peakProb)}
                            </p>
                          </div>
                          <RiskBadge category={item.category} />
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="py-4 text-center text-xs text-slate-500">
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
