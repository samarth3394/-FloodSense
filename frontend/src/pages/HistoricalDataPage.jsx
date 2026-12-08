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
        <p className="text-sm text-white/70">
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
          <StatCard label="Archive Records" value={summary.total_records} accent="text-white" />
          <StatCard label="Stations Covered" value={summary.stations_covered} accent="text-white" />
          <StatCard
            label="Max Daily Rainfall"
            value={
              summary.max_daily_rainfall_mm !== null
                ? `${summary.max_daily_rainfall_mm} mm`
                : "—"
            }
            accent="text-amber-300"
          />
          <StatCard
            label="Avg Daily Rainfall"
            value={
              summary.avg_daily_rainfall_mm !== null
                ? `${summary.avg_daily_rainfall_mm} mm`
                : "—"
            }
            accent="text-emerald-300"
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
        <div className="rounded-2xl border border-white/15 bg-white/[0.08] p-6 text-sm text-white/75 backdrop-blur-md">
          No historical archive records found for this filter.
        </div>
      ) : (
        <>
          <div className="rounded-2xl border border-white/15 bg-white/[0.08] p-5 backdrop-blur-md">
            <h3 className="text-sm font-semibold text-white">
              Historical Rainfall &amp; Mean Temperature
            </h3>
            <div className="mt-4 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={records}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.12)" />
                  <XAxis dataKey="date" stroke="rgba(255,255,255,0.65)" fontSize={11} />
                  <YAxis stroke="rgba(255,255,255,0.65)" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "rgba(15, 27, 21, 0.92)",
                      borderColor: "rgba(255,255,255,0.2)",
                      borderRadius: "12px",
                      color: "#ffffff",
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
                    stroke="#fbbf24"
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-white/15 bg-white/[0.08] backdrop-blur-md">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/15 bg-black/20 uppercase text-white/65">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Station</th>
                  <th className="px-4 py-3">Basin</th>
                  <th className="px-4 py-3">Rainfall (mm)</th>
                  <th className="px-4 py-3">Temp Min/Max (°C)</th>
                  <th className="px-4 py-3">Condition</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {records.slice(0, 50).map((r) => (
                  <tr key={`${r.station_id}-${r.date}`} className="hover:bg-white/[0.06]">
                    <td className="px-4 py-2.5 text-white/75">{r.date}</td>
                    <td className="px-4 py-2.5 font-medium text-white">
                      {r.station_name} ({r.station_id})
                    </td>
                    <td className="px-4 py-2.5 text-white/75">{r.basin}</td>
                    <td className="px-4 py-2.5 font-medium text-emerald-300">
                      {r.precipitation_mm ?? "Missing"}
                    </td>
                    <td className="px-4 py-2.5 text-white/75">
                      {r.temperature_min_c ?? "—"} / {r.temperature_max_c ?? "—"}
                    </td>
                    <td className="px-4 py-2.5 text-white/65">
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
