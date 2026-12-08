import { useState } from "react";

const NAV_ITEMS = [
  { id: "overview", label: "Overview Dashboard" },
  { id: "map", label: "Maharashtra Risk Map" },
  { id: "details", label: "District Risk Details" },
  { id: "analytics", label: "Rainfall Analytics" },
  { id: "historical", label: "Historical Data" },
  { id: "simulation", label: "Scenario Simulation" },
  { id: "model", label: "Model Information" },
];

export function Layout({ activePage, onNavigate, health, children }) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col lg:flex-row">
      {/* Mobile Header */}
      <header className="flex items-center justify-between border-b border-slate-800 bg-slate-900/90 px-4 py-3 lg:hidden">
        <div>
          <span className="text-lg font-bold text-sky-400">FloodSense</span>
          <span className="ml-2 text-xs text-slate-400">Maharashtra</span>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200"
        >
          {mobileOpen ? "Close" : "Menu"}
        </button>
      </header>

      {/* Sidebar Navigation */}
      <aside
        className={`${
          mobileOpen ? "block" : "hidden"
        } w-full border-b border-slate-800 bg-slate-900/80 lg:block lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r`}
      >
        <div className="hidden lg:block border-b border-slate-800 px-5 py-5">
          <h1 className="text-xl font-bold tracking-tight text-sky-400">
            FloodSense
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Maharashtra Early Warning System
          </p>
        </div>

        <nav className="space-y-1 p-3">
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
                className={`w-full rounded-lg px-3 py-2 text-left text-sm font-medium transition ${
                  active
                    ? "bg-sky-500/15 text-sky-300 border border-sky-500/30"
                    : "text-slate-300 hover:bg-slate-800/70 hover:text-white"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* System Status Footer */}
        <div className="border-t border-slate-800 p-4 text-xs">
          <p className="font-semibold uppercase tracking-wider text-slate-500">
            System Status
          </p>
          {health ? (
            <div className="mt-2 space-y-1">
              <p className="text-emerald-400">API: {health.status}</p>
              <p className="text-slate-300">DB: {health.database}</p>
              <p
                className={
                  health.ml_model_loaded ? "text-emerald-400" : "text-amber-400"
                }
              >
                GRU Model: {health.ml_model_loaded ? "Loaded" : "Not Loaded"}
              </p>
            </div>
          ) : (
            <p className="mt-2 text-amber-400">Backend offline</p>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
        {children}
      </main>
    </div>
  );
}
