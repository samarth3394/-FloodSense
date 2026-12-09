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
    <div className="flex flex-col gap-3 rounded-2xl border border-white/15 bg-white/[0.08] p-3.5 backdrop-blur-md sm:flex-row sm:flex-wrap sm:items-center">
      <div className="flex w-full min-w-0 flex-col gap-1 sm:w-auto sm:flex-row sm:items-center sm:gap-2">
        <label className="shrink-0 text-xs font-semibold text-white/70">Basin:</label>
        <select
          value={selectedBasin}
          onChange={(e) => onBasinChange(e.target.value)}
          className="w-full min-w-0 max-w-full rounded-xl border border-white/20 bg-[#142319]/90 px-3 py-2 text-sm text-white focus:border-emerald-300/60 focus:outline-none sm:w-auto sm:py-1.5"
        >
          {BASINS.map((b) => (
            <option key={b || "all"} value={b} className="bg-[#142319] text-white">
              {b ? `${b} Basin` : "All Basins (36 Stations)"}
            </option>
          ))}
        </select>
      </div>

      {showStationSelect && (
        <div className="flex w-full min-w-0 flex-col gap-1 sm:w-auto sm:flex-row sm:items-center sm:gap-2">
          <label className="shrink-0 text-xs font-semibold text-white/70">
            District / Station:
          </label>
          <select
            value={selectedStationId}
            onChange={(e) => onStationChange(e.target.value)}
            className="w-full min-w-0 max-w-full rounded-xl border border-white/20 bg-[#142319]/90 px-3 py-2 text-sm text-white focus:border-emerald-300/60 focus:outline-none sm:w-auto sm:py-1.5"
          >
            <option value="" className="bg-[#142319] text-white">
              Select Station...
            </option>
            {filteredStations.map((s) => (
              <option
                key={s.station_id}
                value={s.station_id}
                className="bg-[#142319] text-white"
              >
                {s.name} ({s.station_id})
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
