import { useEffect, useRef, useState } from "react";
import { fetchDistrictRisks, fetchStations } from "../api/client";
import {
  requestFloodNotificationPermission,
  sendFloodLocalNotification,
} from "../utils/notifications";
import { formatPct, getRiskCategory } from "../utils/risk";
import { MonsoonBackdrop } from "./MonsoonBackdrop";
import { RiskBadge } from "./RiskBadge";

const ADMIN_NAV_ITEMS = [
  { id: "overview", label: "Overview Dashboard", icon: "⊞" },
  { id: "map", label: "Maharashtra Risk Map", icon: "⌖" },
  { id: "details", label: "District Risk Details", icon: "◈" },
  { id: "analytics", label: "Rainfall Analytics", icon: "∿" },
  { id: "historical", label: "Historical Data", icon: "◷" },
  { id: "simulation", label: "Scenario Simulation", icon: "⚡" },
  { id: "model", label: "Model Information", icon: "⚙" },
  { id: "reports", label: "Citizen SOS Reports", icon: "⚑" },
];

const USER_NAV_ITEMS = [
  { id: "map", label: "Maharashtra Risk Map", icon: "⌖" },
  { id: "details", label: "District Risk Details", icon: "◈" },
  { id: "analytics", label: "Rainfall Analytics", icon: "∿" },
  { id: "reports", label: "Report Flood / SOS", icon: "⚑" },
];

export function Layout({
  activePage,
  onNavigate,
  onSelectStation,
  health,
  user,
  onLogout,
  children,
}) {
  const isAdmin = user?.role === "admin";
  const navItems = isAdmin ? ADMIN_NAV_ITEMS : USER_NAV_ITEMS;
  const bottomTabs = isAdmin
    ? [
        { id: "overview", label: "Overview", icon: "⊞" },
        { id: "map", label: "Map", icon: "⌖" },
        { id: "details", label: "Districts", icon: "◈" },
        { id: "reports", label: "SOS", icon: "⚑" },
      ]
    : [
        { id: "map", label: "Map", icon: "⌖" },
        { id: "details", label: "Districts", icon: "◈" },
        { id: "analytics", label: "Rainfall", icon: "∿" },
        { id: "reports", label: "Report SOS", icon: "⚑" },
      ];
  const [mobileOpen, setMobileOpen] = useState(false);

  // Search state
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [stations, setStations] = useState([]);

  // Notification state
  const [notifOpen, setNotifOpen] = useState(false);
  const [riskAlerts, setRiskAlerts] = useState([]);
  const notifiedOnceRef = useRef(false);

  useEffect(() => {
    requestFloodNotificationPermission();
  }, []);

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
        if (elevated.length > 0 && !notifiedOnceRef.current) {
          notifiedOnceRef.current = true;
          const top = elevated[0];
          sendFloodLocalNotification({
            title: `FloodSense Alert: ${elevated.length} District(s) Elevated`,
            body: `${top.station_name} (${top.station_id}) at ${top.category} risk (${formatPct(top.peakProb)}).`,
          });
        }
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

  const systemTooltip = health
    ? `API: ${health.status} | DB: ${health.database} | GRU: ${
        health.ml_model_loaded ? "Loaded" : "Not Loaded"
      }`
    : "Backend offline";

  return (
    <div className="relative min-h-screen w-full text-slate-100">
      {/* Fixed Storm & Green Fields Background matching Landing Page */}
      <MonsoonBackdrop />

      <div className="relative z-10 flex min-h-screen w-full flex-col overflow-x-hidden lg:flex-row">
        {/* Native Mobile App Header */}
        <header className="sticky top-0 z-40 flex items-center justify-between border-b border-emerald-400/15 bg-[#0B1810]/95 px-4 py-3 backdrop-blur-xl lg:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label="Toggle Menu"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-400/20 bg-emerald-400/10 text-base font-bold text-emerald-200 active:scale-95 transition"
            >
              {mobileOpen ? "✕" : "☰"}
            </button>
            <div className="min-w-0">
              <span className="block truncate text-sm font-bold leading-tight text-white">
                {navItems.find((i) => i.id === activePage)?.label || "FloodSense"}
              </span>
              <span className="block text-[11px] text-emerald-300/80">
                {isAdmin ? "SDMA Officer" : "Citizen Portal"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSearchOpen((prev) => !prev);
                setNotifOpen(false);
              }}
              aria-label="Search Stations"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white/85 active:scale-95 transition"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-3.5-3.5" strokeLinecap="round" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => {
                setNotifOpen((prev) => !prev);
                setSearchOpen(false);
              }}
              aria-label="Risk Notifications"
              className="relative flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white/85 active:scale-95 transition"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0" strokeLinecap="round" />
              </svg>
              {riskAlerts.length > 0 && (
                <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                  {riskAlerts.length}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Compact Icon-Only Frosted Glass Rail (Desktop) + Clean Vertical Drawer (Mobile) */}
        <aside
          className={`${
            mobileOpen ? "block" : "hidden"
          } relative z-30 w-full border-b border-white/15 bg-[#101d14]/95 backdrop-blur-2xl lg:flex lg:w-[76px] lg:shrink-0 lg:flex-col lg:items-center lg:justify-between lg:border-b-0 lg:border-r lg:bg-black/35 lg:py-5`}
        >
          <div className="flex flex-col items-stretch gap-2 p-3 lg:items-center lg:gap-4 lg:p-0">
            {/* Brand Logo (Desktop Only - Mobile uses Header) */}
            <button
              type="button"
              onClick={() => onNavigate("landing")}
              title="Back to Home"
              className="group relative hidden h-10 w-10 items-center justify-center rounded-xl bg-white/20 text-xs font-bold text-white shadow-xs hover:bg-white/30 transition lg:flex"
            >
              FS
              <span className="pointer-events-none hidden lg:block absolute left-full ml-3 whitespace-nowrap rounded-lg border border-white/20 bg-[#142319]/95 px-2.5 py-1 text-xs font-medium text-white opacity-0 shadow-lg transition group-hover:opacity-100">
                Back to Home
              </span>
            </button>

            {/* Navigation Items */}
            <nav className="flex w-full flex-col gap-1.5 lg:w-auto lg:items-center lg:gap-2.5">
              {navItems.map((item) => {
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={item.label}
                    onClick={() => {
                      onNavigate(item.id);
                      setMobileOpen(false);
                    }}
                    className={`group relative flex w-full items-center justify-start gap-3 rounded-xl px-3.5 py-3 text-left text-sm transition lg:h-10 lg:w-10 lg:justify-center lg:gap-0 lg:px-0 lg:py-0 lg:text-base ${
                      active
                        ? "border border-emerald-300/40 bg-emerald-400/25 text-white shadow-xs"
                        : "text-white/80 hover:bg-white/15 hover:text-white"
                    }`}
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center text-base">
                      {item.icon}
                    </span>
                    {/* Hover Tooltip (Desktop) */}
                    <span className="pointer-events-none hidden lg:block absolute left-full ml-3 z-50 whitespace-nowrap rounded-lg border border-white/20 bg-[#142319]/95 px-2.5 py-1 text-xs font-medium text-white opacity-0 shadow-lg transition group-hover:opacity-100">
                      {item.label}
                    </span>
                    {/* Full Label (Mobile) */}
                    <span className="text-sm font-medium lg:hidden">
                      {item.label}
                    </span>
                  </button>
                );
              })}

              {/* Signed-in user info & Logout inside mobile menu */}
              {user && (
                <div className="mt-2 flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 lg:hidden">
                  <div>
                    <p className="text-xs font-semibold text-white">
                      {user.full_name}
                    </p>
                    <p className="text-[10px] text-emerald-300">
                      {isAdmin ? "Admin / Officer" : "Citizen User"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      onLogout?.();
                    }}
                    className="rounded-lg border border-rose-300/30 bg-rose-500/15 px-2.5 py-1 text-xs font-medium text-rose-200"
                  >
                    Logout
                  </button>
                </div>
              )}

              {/* Back to Home link inside mobile menu */}
              <button
                type="button"
                onClick={() => {
                  onNavigate("landing");
                  setMobileOpen(false);
                }}
                className="mt-1 flex w-full items-center justify-start gap-3 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-left text-sm text-white/80 hover:bg-white/15 lg:hidden"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center text-base">
                  ⌂
                </span>
                <span className="text-sm font-medium">Home Screen</span>
              </button>
            </nav>
          </div>

          {/* Compact System Status Dot + Desktop Logout */}
          <div className="hidden lg:flex flex-col items-center gap-3">
            {user && (
              <button
                type="button"
                title={`Logout (${user.full_name} - ${isAdmin ? "Admin" : "Citizen"})`}
                onClick={onLogout}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-rose-300/25 bg-rose-500/10 text-xs font-bold text-rose-200 hover:bg-rose-500/25 transition"
              >
                ⎋
              </button>
            )}
            <div
              title={systemTooltip}
              className="group relative flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/5"
            >
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  health?.ml_model_loaded
                    ? "bg-emerald-400"
                    : health
                    ? "bg-amber-400"
                    : "bg-rose-400"
                }`}
              />
              <span className="pointer-events-none absolute left-full ml-3 z-50 whitespace-nowrap rounded-lg border border-white/20 bg-[#142319]/95 px-2.5 py-1 text-xs font-medium text-white opacity-0 shadow-lg transition group-hover:opacity-100">
                {systemTooltip}
              </span>
            </div>
          </div>
        </aside>

        {/* Main Content Scrolling Smoothly Over Fixed Image */}
        <main className="flex-1 bg-[#0A160F]/85 p-4 pb-24 sm:p-6 lg:bg-[#112016]/65 lg:p-8 lg:pb-8 backdrop-blur-md">
          {/* Top-right Search & Risk Notification Bar (Desktop; Mobile uses Header) */}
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
                className={`hidden lg:flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-md transition ${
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
                <div className="absolute right-0 z-30 mt-2 w-[calc(100vw-2rem)] max-w-80 rounded-2xl border border-white/20 bg-[#142319]/95 p-3 shadow-xl backdrop-blur-xl">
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
                className={`hidden lg:flex relative h-9 w-9 items-center justify-center rounded-full border backdrop-blur-md transition ${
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
                <div className="absolute right-0 z-30 mt-2 w-[calc(100vw-2rem)] max-w-80 rounded-2xl border border-white/20 bg-[#142319]/95 p-3.5 shadow-xl backdrop-blur-xl">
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

                  <button
                    type="button"
                    onClick={() => {
                      sendFloodLocalNotification({
                        title: "FloodSense Test Alert",
                        body:
                          riskAlerts.length > 0
                            ? `${riskAlerts[0].station_name} is at ${riskAlerts[0].category} risk (${formatPct(riskAlerts[0].peakProb)}).`
                            : "System active: All 36 Maharashtra stations are currently Low risk.",
                      });
                    }}
                    className="mt-2 w-full rounded-xl border border-emerald-300/35 bg-emerald-400/15 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-400/25 active:scale-95 transition"
                  >
                    Test Mobile Notification
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="mx-auto max-w-7xl">{children}</div>
        </main>

        {/* Mobile Bottom Quick-Navigation Bar */}
        <nav
          aria-label="Mobile Navigation"
          className="fixed bottom-0 left-0 right-0 z-40 flex items-center justify-around border-t border-white/15 bg-[#101d14]/95 px-2 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-xl lg:hidden"
        >
          {bottomTabs.map((tab) => {
            const active = activePage === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  onNavigate(tab.id);
                  setMobileOpen(false);
                }}
                className={`flex flex-1 flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition ${
                  active
                    ? "bg-emerald-400/20 text-emerald-200"
                    : "text-white/70 active:bg-white/10"
                }`}
              >
                <span className="text-base leading-none">{tab.icon}</span>
                <span>{tab.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className={`flex flex-1 flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition ${
              mobileOpen
                ? "bg-emerald-400/20 text-emerald-200"
                : "text-white/70 active:bg-white/10"
            }`}
          >
            <span className="text-base leading-none">☰</span>
            <span>More</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
