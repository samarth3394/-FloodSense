import { useState } from "react";

const NAV_ITEMS = [
  { id: "overview", label: "Overview Dashboard", icon: "⊞" },
  { id: "map", label: "Maharashtra Risk Map", icon: "⌖" },
  { id: "details", label: "District Risk Details", icon: "◈" },
  { id: "analytics", label: "Rainfall Analytics", icon: "∿" },
  { id: "historical", label: "Historical Data", icon: "◷" },
  { id: "simulation", label: "Scenario Simulation", icon: "⚡" },
  { id: "model", label: "Model Information", icon: "⚙" },
];

export function Layout({ activePage, onNavigate, health, children }) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen w-full bg-[#162328] text-slate-100">
      <div className="flex min-h-screen w-full flex-col overflow-hidden lg:flex-row">

        {/* Mobile Header */}
        <header className="relative z-10 flex items-center justify-between border-b border-white/15 bg-white/10 px-4 py-3 backdrop-blur-xl lg:hidden">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/20 text-xs font-bold text-white">
              FS
            </span>
            <span className="text-base font-bold text-white">FloodSense</span>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-medium text-white"
          >
            {mobileOpen ? "Close" : "Menu"}
          </button>
        </header>

        {/* Frosted Glass Sidebar Navigation */}
        <aside
          className={`${
            mobileOpen ? "block" : "hidden"
          } relative z-10 w-full border-b border-white/15 bg-white/10 backdrop-blur-2xl lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:justify-between lg:border-b-0 lg:border-r`}
        >
          <div>
            <div className="hidden lg:flex items-center gap-3 border-b border-white/15 px-5 py-5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 text-xs font-bold text-white shadow-sm">
                FS
              </div>
              <div>
                <h1 className="text-lg font-bold tracking-tight text-white">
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
                className="w-full rounded-xl px-3 py-2 text-left text-xs font-medium text-white/75 hover:bg-white/15 hover:text-white transition"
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
                        ? "border border-white/25 bg-white/20 text-white shadow-xs"
                        : "text-white/75 hover:bg-white/10 hover:text-white"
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
          <div className="border-t border-white/15 p-4 text-xs">
            <p className="font-semibold uppercase tracking-wider text-white/55">
              System Status
            </p>
            {health ? (
              <div className="mt-2 space-y-1 text-white/85">
                <p className="text-emerald-300">API: {health.status}</p>
                <p>DB: {health.database}</p>
                <p
                  className={
                    health.ml_model_loaded ? "text-emerald-300" : "text-amber-300"
                  }
                >
                  GRU Model: {health.ml_model_loaded ? "Loaded" : "Not Loaded"}
                </p>
              </div>
            ) : (
              <p className="mt-2 text-amber-300">Backend offline</p>
            )}
          </div>
        </aside>

        {/* Main Content */}
        <main className="relative z-10 flex-1 bg-slate-950/55 p-4 sm:p-6 lg:p-8 backdrop-blur-md">
          {/* Top-right Quick Action Symbols inside Main Dashboard */}
          <div className="mx-auto mb-5 flex max-w-7xl items-center justify-end gap-2.5">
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
              title="Maharashtra Risk Map"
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
          </div>
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
