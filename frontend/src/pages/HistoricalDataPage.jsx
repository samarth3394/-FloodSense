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
        <h2 className="text-2xl font-bold text-slate-900">Historical Data</h2>
        <p className="text-sm text-slate-500">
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
            accent="text-amber-600"
          />
          <StatCard
            label="Avg Daily Rainfall"
            value={
              summary.avg_daily_rainfall_mm !== null
                ? `${summary.avg_daily_rainfall_mm} mm`
                : "—"
            }
            accent="text-emerald-600"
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
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 shadow-2xs">
          No historical archive records found for this filter.
        </div>
      ) : (
        <>
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs">
            <h3 className="text-sm font-semibold text-slate-900">
              Historical Rainfall &amp; Mean Temperature
            </h3>
            <div className="mt-4 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={records}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" stroke="#64748b" fontSize={11} />
                  <YAxis stroke="#64748b" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#ffffff",
                      borderColor: "#e2e8f0",
                      borderRadius: "12px",
                      color: "#0f172a",
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="precipitation_mm"
                    name="Rainfall (mm)"
                    stroke="#0284c7"
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="temperature_mean_c"
                    name="Mean Temp (°C)"
                    stroke="#d97706"
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200/90 bg-white shadow-2xs">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/80 uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Station</th>
                  <th className="px-4 py-3">Basin</th>
                  <th className="px-4 py-3">Rainfall (mm)</th>
                  <th className="px-4 py-3">Temp Min/Max (°C)</th>
                  <th className="px-4 py-3">Condition</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {records.slice(0, 50).map((r) => (
                  <tr key={`${r.station_id}-${r.date}`} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 text-slate-600">{r.date}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">
                      {r.station_name} ({r.station_id})
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{r.basin}</td>
                    <td className="px-4 py-2.5 font-medium text-sky-700">
                      {r.precipitation_mm ?? "Missing"}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {r.temperature_min_c ?? "—"} / {r.temperature_max_c ?? "—"}
                    </td>
                    <td className="px-4 py-2.5 text-slate-500">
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
