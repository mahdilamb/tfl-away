import { useState } from "react";
import { CircleMarker, Popup, useMapEvents } from "react-leaflet";
import type { Station } from "../types";

function stationColor(s: Station): string {
  if (!s.installed || s.locked) return "#999";
  if (s.nb_bikes === 0) return "#e74c3c";
  if (s.nb_empty_docks === 0) return "#e67e22";
  return "#2ecc71";
}

function zoomToRadius(zoom: number): number {
  if (zoom >= 16) return 10;
  if (zoom >= 14) return 7;
  if (zoom >= 12) return 5;
  if (zoom >= 10) return 3;
  return 2;
}

export function StationMarkers({ stations }: { stations: Station[] }) {
  const [zoom, setZoom] = useState(13);

  useMapEvents({
    zoomend(e) {
      setZoom(e.target.getZoom());
    },
  });

  const radius = zoomToRadius(zoom);

  return (
    <>
      {stations.map((s) => (
        <CircleMarker
          key={s.id}
          center={[s.position.lat, s.position.lon]}
          radius={radius}
          pathOptions={{
            color: stationColor(s),
            fillColor: stationColor(s),
            fillOpacity: 0.8,
            weight: 1,
          }}
        >
          <Popup>
            <strong>{s.name}</strong>
            <br />
            Bikes: {s.nb_bikes} ({s.nb_ebikes} e-bikes)
            <br />
            Empty docks: {s.nb_empty_docks} / {s.nb_docks}
          </Popup>
        </CircleMarker>
      ))}
    </>
  );
}
