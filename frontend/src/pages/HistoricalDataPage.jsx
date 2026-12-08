import { useCallback, useEffect, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  fetchHistoricalSummary,
  fetchHistoricalWeather,
  fetchStations,
} from "../api/client";
import { ErrorAlert } from "../components/ErrorAlert";
import { LoadingSpinner } from "../components/LoadingSpinner";
import { StatCard } from "../components/StatCard";
import { StationFilterBar } from "../components/StationFilterBar";

export function HistoricalDataPage() {
  const [stations, setStations] = useState([]);
  const [basin, setBasin] = useState("");
  const [stationId, setStationId] = useState("");
  const [records, setRecords] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchStations().then(setStations).catch(() => {});
  }, []);

  const loadHistorical = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [histRes, sumRes] = await Promise.all([
        fetchHistoricalWeather({ basin, station_id: stationId, limit: 250 }),
        fetchHistoricalSummary(basin),
      ]);
      const sorted = [...(histRes.records || [])].sort((a, b) =>
        a.date.localeCompare(b.date)
      );
      setRecords(sorted);
      setSummary(sumRes);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [basin, stationId]);

  useEffect(() => {
    loadHistorical();
  }, [loadHistorical]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-white">Historical Data</h2>
        <p className="text-sm text-slate-400">
          Open-Meteo Historical Weather Archive records stored in FloodSense
        </p>
      </div>

      <StationFilterBar
        stations={stations}
        selectedBasin={basin}
        onBasinChange={setBasin}
        selectedStationId={stationId}
        onStationChange={setStationId}
      />

      {summary && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Archive Records" value={summary.total_records} />
          <StatCard label="Stations Covered" value={summary.stations_covered} />
          <StatCard
            label="Max Daily Rainfall"
            value={
              summary.max_daily_rainfall_mm !== null
                ? `${summary.max_daily_rainfall_mm} mm`
                : "—"
            }
            accent="text-amber-400"
          />
          <StatCard
            label="Avg Daily Rainfall"
            value={
              summary.avg_daily_rainfall_mm !== null
                ? `${summary.avg_daily_rainfall_mm} mm`
                : "—"
            }
            accent="text-emerald-400"
          />
        </div>
      )}

      {loading ? (
        <LoadingSpinner label="Loading historical weather archive..." />
      ) : error ? (
        <ErrorAlert
          title="Historical Data Error"
          message={error}
          onRetry={loadHistorical}
        />
      ) : records.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6 text-sm text-slate-400">
          No historical archive records found for this filter.
        </div>
      ) : (
        <>
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
            <h3 className="text-sm font-semibold text-white">
              Historical Rainfall &amp; Mean Temperature
            </h3>
            <div className="mt-4 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={records}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="date" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0f172a",
                      borderColor: "#334155",
                      color: "#f8fafc",
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="precipitation_mm"
                    name="Rainfall (mm)"
                    stroke="#38bdf8"
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="temperature_mean_c"
                    name="Mean Temp (°C)"
                    stroke="#f59e0b"
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/60">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 bg-slate-900 uppercase text-slate-400">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Station</th>
                  <th className="px-4 py-3">Basin</th>
                  <th className="px-4 py-3">Rainfall (mm)</th>
                  <th className="px-4 py-3">Temp Min/Max (°C)</th>
                  <th className="px-4 py-3">Condition</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {records.slice(0, 50).map((r) => (
                  <tr key={`${r.station_id}-${r.date}`}>
                    <td className="px-4 py-2.5 text-slate-300">{r.date}</td>
                    <td className="px-4 py-2.5 font-medium text-white">
                      {r.station_name} ({r.station_id})
                    </td>
                    <td className="px-4 py-2.5 text-slate-300">{r.basin}</td>
                    <td className="px-4 py-2.5 text-sky-300">
                      {r.precipitation_mm ?? "Missing"}
                    </td>
                    <td className="px-4 py-2.5 text-slate-300">
                      {r.temperature_min_c ?? "—"} / {r.temperature_max_c ?? "—"}
                    </td>
                    <td className="px-4 py-2.5 text-slate-400">
                      {r.weather_condition || "Unavailable"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
