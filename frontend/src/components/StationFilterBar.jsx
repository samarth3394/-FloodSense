import { BASINS } from "../utils/risk";

export function StationFilterBar({
  stations = [],
  selectedBasin,
  onBasinChange,
  selectedStationId,
  onStationChange,
  showStationSelect = true,
}) {
  const filteredStations = selectedBasin
    ? stations.filter((s) => s.basin === selectedBasin)
    : stations;

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-2xs">
      <div className="flex items-center gap-2">
        <label className="text-xs font-semibold text-slate-500">Basin:</label>
        <select
          value={selectedBasin}
          onChange={(e) => onBasinChange(e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-800 focus:border-sky-500 focus:bg-white focus:outline-none"
        >
          {BASINS.map((b) => (
            <option key={b || "all"} value={b}>
              {b ? `${b} Basin` : "All Basins (36 Stations)"}
            </option>
          ))}
        </select>
      </div>

      {showStationSelect && (
        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-500">
            District / Station:
          </label>
          <select
            value={selectedStationId}
            onChange={(e) => onStationChange(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-800 focus:border-sky-500 focus:bg-white focus:outline-none"
          >
            <option value="">Select Station...</option>
            {filteredStations.map((s) => (
              <option key={s.station_id} value={s.station_id}>
                {s.name} ({s.station_id})
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
