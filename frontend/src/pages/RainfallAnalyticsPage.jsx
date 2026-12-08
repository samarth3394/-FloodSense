import { useCallback, useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fetchStations, fetchWeatherData } from "../api/client";
import { ErrorAlert } from "../components/ErrorAlert";
import { LoadingSpinner } from "../components/LoadingSpinner";
import { StationFilterBar } from "../components/StationFilterBar";

export function RainfallAnalyticsPage() {
  const [stations, setStations] = useState([]);
  const [basin, setBasin] = useState("");
  const [stationId, setStationId] = useState("");
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchStations().then(setStations).catch(() => {});
  }, []);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchWeatherData({
        basin,
        station_id: stationId,
        limit: 200,
      });
      // Sort chronologically for time-series charting
      const sorted = [...(res.records || [])].sort((a, b) =>
        a.date.localeCompare(b.date)
      );
      setRecords(sorted);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [basin, stationId]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  // Aggregate total rainfall by station for bar chart
  const byStationMap = {};
  records.forEach((r) => {
    if (!byStationMap[r.station_name]) {
      byStationMap[r.station_name] = { station: r.station_name, rainfall_mm: 0 };
    }
    byStationMap[r.station_name].rainfall_mm += r.precipitation_mm || 0;
  });
  const stationTotals = Object.values(byStationMap).slice(0, 15);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-white">Rainfall Analytics</h2>
        <p className="text-sm text-slate-400">
          Precipitation and temperature trends from collected Open-Meteo records
        </p>
      </div>

      <StationFilterBar
        stations={stations}
        selectedBasin={basin}
        onBasinChange={setBasin}
        selectedStationId={stationId}
        onStationChange={setStationId}
      />

      {loading ? (
        <LoadingSpinner label="Loading rainfall analytics..." />
      ) : error ? (
        <ErrorAlert title="Analytics Error" message={error} onRetry={loadAnalytics} />
      ) : records.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6 text-sm text-slate-400">
          No stored weather records found for this filter. Collect Open-Meteo forecast or historical data from the Overview page first.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
            <h3 className="text-sm font-semibold text-white">
              Daily Precipitation Timeline (mm)
            </h3>
            <div className="mt-4 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={records}>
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
                  <Area
                    type="monotone"
                    dataKey="precipitation_mm"
                    name="Precipitation (mm)"
                    stroke="#38bdf8"
                    fill="#38bdf8"
                    fillOpacity={0.25}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
            <h3 className="text-sm font-semibold text-white">
              Cumulative Rainfall by Station (mm)
            </h3>
            <div className="mt-4 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stationTotals}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="station" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0f172a",
                      borderColor: "#334155",
                      color: "#f8fafc",
                    }}
                  />
                  <Bar
                    dataKey="rainfall_mm"
                    name="Total Rainfall (mm)"
                    fill="#34d399"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
