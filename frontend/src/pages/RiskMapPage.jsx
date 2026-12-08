import { useCallback, useEffect, useState } from "react";
import { fetchDistrictRisks, fetchStations } from "../api/client";
import { ErrorAlert } from "../components/ErrorAlert";
import { LoadingSpinner } from "../components/LoadingSpinner";
import { MaharashtraMap } from "../components/MaharashtraMap";
import { StationFilterBar } from "../components/StationFilterBar";
import { RISK_STYLES } from "../utils/risk";

export function RiskMapPage({ onSelectStationPage }) {
  const [stations, setStations] = useState([]);
  const [basin, setBasin] = useState("");
  const [horizon, setHorizon] = useState("24h");
  const [riskMap, setRiskMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadMapData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const stList = await fetchStations(basin);
      setStations(stList);
      try {
        const risks = await fetchDistrictRisks(basin);
        const byId = {};
        (risks.districts || []).forEach((d) => {
          byId[d.station_id] = d;
        });
        setRiskMap(byId);
      } catch (err) {
        setRiskMap({});
        setError(err.message);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [basin]);

  useEffect(() => {
    loadMapData();
  }, [loadMapData]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-white">
            Maharashtra Risk Map
          </h2>
          <p className="text-sm text-white/70">
            Interactive Leaflet map of 36 basin stations colored by live GRU flood-proxy risk
          </p>
        </div>

        <div className="flex items-center gap-2">
          {["24h", "48h", "72h"].map((h) => (
            <button
              key={h}
              type="button"
              onClick={() => setHorizon(h)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                horizon === h
                  ? "bg-white text-slate-900 shadow-sm"
                  : "border border-white/20 bg-white/10 text-white/80 hover:bg-white/20"
              }`}
            >
              {h} Horizon
            </button>
          ))}
        </div>
      </div>

      <StationFilterBar
        stations={stations}
        selectedBasin={basin}
        onBasinChange={setBasin}
        selectedStationId=""
        onStationChange={(id) => id && onSelectStationPage(id)}
      />

      {error && (
        <ErrorAlert
          title="Live Risk Overlay Unavailable"
          message={`${error} Stations remain plotted at their true coordinates.`}
          onRetry={loadMapData}
        />
      )}

      {loading ? (
        <LoadingSpinner label="Loading Maharashtra station coordinates..." />
      ) : (
        <MaharashtraMap
          stations={stations}
          riskMap={riskMap}
          horizon={horizon}
          onSelectStation={onSelectStationPage}
          heightClass="h-[520px]"
        />
      )}

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-white/15 bg-white/[0.08] px-4 py-3 text-xs text-white/85 backdrop-blur-md">
        <span className="font-semibold text-white/60">Risk Legend:</span>
        {["Low", "Medium", "High", "Severe", "Unknown"].map((tier) => (
          <div key={tier} className="flex items-center gap-1.5">
            <span className={`h-2.5 w-2.5 rounded-full ${RISK_STYLES[tier].dot}`} />
            <span>{tier}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
