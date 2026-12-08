import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fetchStations, runScenarioSimulation } from "../api/client";
import { ErrorAlert } from "../components/ErrorAlert";
import { LoadingSpinner } from "../components/LoadingSpinner";
import { RiskBadge } from "../components/RiskBadge";
import { StationFilterBar } from "../components/StationFilterBar";
import { formatPct } from "../utils/risk";

export function SimulationPage() {
  const [stations, setStations] = useState([]);
  const [basin, setBasin] = useState("");
  const [stationId, setStationId] = useState("MH-KRI-01");
  const [multiplier, setMultiplier] = useState(2.0);
  const [overrideRain, setOverrideRain] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  useEffect(() => {
    fetchStations().then(setStations).catch(() => {});
  }, []);

  async function handleRunSimulation(e) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const payload = {
        station_id: stationId,
        rainfall_multiplier: Number(multiplier),
        override_latest_rainfall_mm:
          overrideRain !== "" ? Number(overrideRain) : null,
      };
      const res = await runScenarioSimulation(payload);
      setResult(res);
    } catch (err) {
      setError(err.message);
      setResult(null);
    } finally {
      setLoading(false);
    }
  }

  const chartData = result
    ? [
        {
          horizon: "24h",
          Baseline: +(result.baseline_prediction.prob_24h * 100).toFixed(1),
          Simulated: +(result.simulated_prediction.prob_24h * 100).toFixed(1),
        },
        {
          horizon: "48h",
          Baseline: +(result.baseline_prediction.prob_48h * 100).toFixed(1),
          Simulated: +(result.simulated_prediction.prob_48h * 100).toFixed(1),
        },
        {
          horizon: "72h",
          Baseline: +(result.baseline_prediction.prob_72h * 100).toFixed(1),
          Simulated: +(result.simulated_prediction.prob_72h * 100).toFixed(1),
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-white">
          Scenario Simulation
        </h2>
        <p className="text-sm text-white/70">
          What-if rainfall stress testing using the trained PyTorch GRU model
        </p>
      </div>

      <StationFilterBar
        stations={stations}
        selectedBasin={basin}
        onBasinChange={setBasin}
        selectedStationId={stationId}
        onStationChange={setStationId}
      />

      <form
        onSubmit={handleRunSimulation}
        className="rounded-2xl border border-white/15 bg-white/[0.08] p-5 backdrop-blur-md space-y-4"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-white/75">
              Rainfall Multiplier ({multiplier}x)
            </label>
            <input
              type="range"
              min="0.5"
              max="5.0"
              step="0.25"
              value={multiplier}
              onChange={(e) => setMultiplier(e.target.value)}
              className="mt-2 w-full accent-emerald-400"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-white/75">
              Override Latest Day Rainfall (mm, optional)
            </label>
            <input
              type="number"
              min="0"
              max="1500"
              placeholder="e.g. 140"
              value={overrideRain}
              onChange={(e) => setOverrideRain(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-sm text-white placeholder-white/50 focus:border-emerald-300/60 focus:outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading || !stationId}
          className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-slate-900 shadow-sm hover:bg-slate-100 disabled:opacity-50 transition"
        >
          {loading ? "Running GRU Simulation..." : "Run Scenario Simulation"}
        </button>
      </form>

      {loading && <LoadingSpinner label="Running PyTorch GRU simulation..." />}
      {error && <ErrorAlert title="Simulation Failed" message={error} />}

      {result && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-white/15 bg-white/[0.08] p-5 backdrop-blur-md">
            <h3 className="text-sm font-semibold text-white">
              Baseline vs. Simulated Risk ({result.station_name})
            </h3>
            <div className="mt-4 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.12)" />
                  <XAxis dataKey="horizon" stroke="rgba(255,255,255,0.65)" />
                  <YAxis stroke="rgba(255,255,255,0.65)" domain={[0, 100]} unit="%" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "rgba(15, 27, 21, 0.92)",
                      borderColor: "rgba(255,255,255,0.2)",
                      borderRadius: "12px",
                      color: "#ffffff",
                    }}
                  />
                  <Legend />
                  <Bar dataKey="Baseline" fill="#38bdf8" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Simulated" fill="#fb923c" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {["24h", "48h", "72h"].map((h) => {
              const simProb = result.simulated_prediction[`prob_${h}`];
              const baseProb = result.baseline_prediction[`prob_${h}`];
              return (
                <div
                  key={h}
                  className="rounded-2xl border border-white/15 bg-white/[0.08] p-4 backdrop-blur-md"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white/65">
                      {h} Simulated
                    </span>
                    <RiskBadge probability={simProb} />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-white">
                    {formatPct(simProb)}
                  </p>
                  <p className="mt-1 text-xs text-white/65">
                    Baseline: {formatPct(baseProb)}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
