import { useMemo } from "react";
import { GeoJSON, Marker, Popup } from "react-leaflet";
import L from "leaflet";
import type { Isochrone } from "../types";

// ColorBrewer Paired palette for isochrones
const MODE_STYLES: Record<string, { color: string; fillColor: string }> = {
  walk: { color: "#e41a1c", fillColor: "#fb9a99" },
  cycle: { color: "#377eb8", fillColor: "#a6cee3" },
  bus: { color: "#4daf4a", fillColor: "#b2df8a" },
};

function makeIcon(label: string, color: string) {
  return L.divIcon({
    className: "",
    html: `<div style="background:${color};color:#fff;border-radius:50%;width:28px;height:28px;display:flex;align-items:center;justify-content:center;font-weight:bold;font-size:14px;border:2px solid #fff;box-shadow:0 2px 4px rgba(0,0,0,.3)">${label}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

interface IsochroneLayerProps {
  isochrones: Isochrone[];
}

export function IsochroneLayer({ isochrones }: IsochroneLayerProps) {
  const layers = useMemo(
    () =>
      isochrones.map((iso, i) => {
        const style = MODE_STYLES[iso.mode] ?? {
          color: "#999",
          fillColor: "#999",
        };
        return { iso, style, key: `${iso.mode}-${i}` };
      }),
    [isochrones]
  );

  return (
    <>
      {layers.map(({ iso, style, key }) => (
        <GeoJSON
          key={key}
          data={iso.geojson}
          style={{
            color: style.color,
            fillColor: style.fillColor,
            fillOpacity: 0.25,
            weight: 2,
            opacity: 0.8,
          }}
        />
      ))}
      {isochrones
        .filter((iso) => iso.station)
        .map((iso, i) => (
          <Marker
            key={`station-${i}`}
            position={[iso.station!.position.lat, iso.station!.position.lon]}
            icon={makeIcon("\u{1F6B2}", "#377eb8")}
          >
            <Popup>
              Dock: {iso.station!.name}
              <br />
              {iso.station!.nb_bikes} bikes available
              <br />
              Cycle reach: {iso.duration_minutes.toFixed(0)} min each way
            </Popup>
          </Marker>
        ))}
    </>
  );
}
