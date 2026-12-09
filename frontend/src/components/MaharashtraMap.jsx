import { useState } from "react";
import {
  CircleMarker,
  MapContainer,
  Polyline,
  Popup,
  TileLayer,
  Tooltip,
} from "react-leaflet";
import { RISK_STYLES, formatPct, getRiskCategory } from "../utils/risk";

const MAHARASHTRA_CENTER = [18.85, 75.5];

const BASEMAPS = {
  clean: {
    label: "Clean Map",
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  },
  terrain: {
    label: "Terrain",
    url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
    attribution: 'Map data: &copy; OpenStreetMap, SRTM | Style: &copy; OpenTopoMap',
  },
  satellite: {
    label: "Satellite",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri",
  },
};

const BASIN_FLOW_COLORS = {
  Godavari: "#0284c7",
  Krishna: "#0d9488",
  Konkan: "#6366f1",
};

export function MaharashtraMap({
  stations = [],
  riskMap = {},
  horizon = "24h",
  onSelectStation,
  heightClass = "h-[540px]",
}) {
  const [basemap, setBasemap] = useState("satellite");
  const activeTile = BASEMAPS[basemap];

  // Group station coordinates by basin to draw subtle river-corridor lines
  const basinLines = ["Godavari", "Krishna", "Konkan"].map((basinName) => {
    const pts = stations
      .filter((s) => s.basin === basinName)
      .map((s) => [s.latitude, s.longitude]);
    return { basinName, pts, color: BASIN_FLOW_COLORS[basinName] };
  });

  return (
    <div
      className={`relative w-full overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm ${heightClass}`}
    >
      {/* Floating Top-Right Basemap Switcher */}
      <div className="absolute top-3 right-3 z-[400] flex items-center gap-1 rounded-xl border border-slate-200/90 bg-white/95 p-1 shadow-sm backdrop-blur-md">
        {Object.entries(BASEMAPS).map(([key, cfg]) => (
          <button
            key={key}
            type="button"
            onClick={() => setBasemap(key)}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
              basemap === key
                ? "bg-sky-600 text-white shadow-2xs"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {cfg.label}
          </button>
        ))}
      </div>

      {/* Floating Bottom-Left Map Info Pill */}
      <div className="pointer-events-none absolute bottom-4 left-4 z-[400] hidden sm:flex items-center gap-3 rounded-xl border border-slate-200/90 bg-white/95 px-3.5 py-2 text-xs text-slate-600 shadow-sm backdrop-blur-md">
        <span className="font-semibold text-slate-900">
          Maharashtra ({stations.length} Stations)
        </span>
        <span className="text-slate-300">|</span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-sky-600" /> Godavari
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-teal-600" /> Krishna
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-indigo-500" /> Konkan
        </span>
      </div>

      <MapContainer
        center={MAHARASHTRA_CENTER}
        zoom={7}
        scrollWheelZoom={true}
        className="h-full w-full bg-slate-100"
      >
        <TileLayer
          key={basemap}
          attribution={activeTile.attribution}
          url={activeTile.url}
        />

        {/* Subtle Basin Corridor Lines */}
        {basinLines.map(
          ({ basinName, pts, color }) =>
            pts.length > 1 && (
              <Polyline
                key={basinName}
                positions={pts}
                pathOptions={{
                  color,
                  weight: 1.5,
                  opacity: 0.35,
                  dashArray: "5 6",
                }}
              />
            )
        )}

        {/* Station Markers with Soft Halo Ring + Hover Tooltip + Rich Popup */}
        {stations.map((st) => {
          const riskItem = riskMap[st.station_id];
          const prob = riskItem ? riskItem[`prob_${horizon}`] : null;
          const category = riskItem ? getRiskCategory(prob) : "Unknown";
          const color = (RISK_STYLES[category] || RISK_STYLES.Unknown).hex;

          return (
            <CircleMarker
              key={st.station_id}
              center={[st.latitude, st.longitude]}
              radius={riskItem ? 14 : 10}
              pathOptions={{
                color,
                fillColor: color,
                fillOpacity: 0.18,
                weight: 1,
                opacity: 0.45,
              }}
            >
              <CircleMarker
                center={[st.latitude, st.longitude]}
                radius={riskItem ? 7 : 5}
                pathOptions={{
                  color: "#ffffff",
                  fillColor: color,
                  fillOpacity: 0.95,
                  weight: 2,
                }}
              >
                <Tooltip direction="top" offset={[0, -6]} opacity={0.95}>
                  <div className="text-xs">
                    <span className="font-semibold text-slate-900">{st.name}</span>
                    {riskItem && (
                      <span className="ml-1.5 text-slate-600">
                        {formatPct(prob)} ({category})
                      </span>
                    )}
                  </div>
                </Tooltip>

                <Popup>
                  <div className="min-w-[205px] space-y-2 text-slate-800">
                    <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-1.5">
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          {st.name}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {st.station_id} • {st.basin} Basin
                        </p>
                      </div>
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
                        style={{ backgroundColor: color }}
                      >
                        {category}
                      </span>
                    </div>

                    {riskItem ? (
                      <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-slate-50 p-2 text-center text-[11px]">
                        <div>
                          <p className="text-slate-400">24h</p>
                          <p className="font-bold text-slate-900">
                            {formatPct(riskItem.prob_24h)}
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-400">48h</p>
                          <p className="font-bold text-slate-900">
                            {formatPct(riskItem.prob_48h)}
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-400">72h</p>
                          <p className="font-bold text-slate-900">
                            {formatPct(riskItem.prob_72h)}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500">
                        Live GRU risk unavailable.
                      </p>
                    )}

                    {onSelectStation && (
                      <button
                        type="button"
                        onClick={() => onSelectStation(st.station_id)}
                        className="w-full rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 transition"
                      >
                        View District Details →
                      </button>
                    )}
                  </div>
                </Popup>
              </CircleMarker>
            </CircleMarker>
          );
        })}
      </MapContainer>
    </div>
  );
}
