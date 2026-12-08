import { CircleMarker, MapContainer, Popup, TileLayer } from "react-leaflet";
import { RISK_STYLES, formatPct, getRiskCategory } from "../utils/risk";

const MAHARASHTRA_CENTER = [19.1, 75.8];

export function MaharashtraMap({
  stations = [],
  riskMap = {},
  horizon = "24h",
  onSelectStation,
  heightClass = "h-[480px]",
}) {
  return (
    <div className={`w-full overflow-hidden rounded-2xl border border-slate-200 shadow-2xs ${heightClass}`}>
      <MapContainer
        center={MAHARASHTRA_CENTER}
        zoom={6}
        scrollWheelZoom={true}
        className="h-full w-full bg-slate-100"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {stations.map((st) => {
          const riskItem = riskMap[st.station_id];
          const prob = riskItem ? riskItem[`prob_${horizon}`] : null;
          const category = riskItem ? getRiskCategory(prob) : "Unknown";
          const color = (RISK_STYLES[category] || RISK_STYLES.Unknown).hex;

          return (
            <CircleMarker
              key={st.station_id}
              center={[st.latitude, st.longitude]}
              radius={riskItem ? 10 : 7}
              pathOptions={{
                color,
                fillColor: color,
                fillOpacity: 0.75,
                weight: 2,
              }}
              eventHandlers={{
                click: () => {
                  if (onSelectStation) onSelectStation(st.station_id);
                },
              }}
            >
              <Popup>
                <div className="min-w-[180px] text-slate-900">
                  <p className="font-bold text-sm">{st.name}</p>
                  <p className="text-xs text-slate-600">
                    {st.station_id} • {st.basin} Basin
                  </p>
                  {riskItem ? (
                    <div className="mt-2 space-y-1 text-xs">
                      <p>
                        <strong>24h:</strong> {formatPct(riskItem.prob_24h)} ({getRiskCategory(riskItem.prob_24h)})
                      </p>
                      <p>
                        <strong>48h:</strong> {formatPct(riskItem.prob_48h)} ({getRiskCategory(riskItem.prob_48h)})
                      </p>
                      <p>
                        <strong>72h:</strong> {formatPct(riskItem.prob_72h)} ({getRiskCategory(riskItem.prob_72h)})
                      </p>
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-slate-500">
                      Live GRU risk unavailable (awaiting model or 7-day data).
                    </p>
                  )}
                </div>
              </Popup>
            </CircleMarker>
          );
        })}
      </MapContainer>
    </div>
  );
}
