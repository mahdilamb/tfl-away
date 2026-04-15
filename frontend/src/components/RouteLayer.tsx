import { Marker, Polyline, Popup } from "react-leaflet";
import L from "leaflet";
import type { PlannedRoute } from "../types";

// ColorBrewer Set1 — distinct per-segment colors
// Index 0: walk to station, 1: cycle, 2: walk from station
const SEGMENT_PALETTE = [
  "#e41a1c", // red — walk to pickup
  "#377eb8", // blue — cycle
  "#4daf4a", // green — walk to destination
  "#984ea3", // purple — bus (future)
];

export function segmentColor(index: number): string {
  return SEGMENT_PALETTE[index % SEGMENT_PALETTE.length];
}

function decodePolyline(
  encoded: string,
  precision: number = 6
): [number, number][] {
  const factor = Math.pow(10, precision);
  const points: [number, number][] = [];
  let idx = 0;
  let lat = 0;
  let lng = 0;

  while (idx < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte: number;
    do {
      byte = encoded.charCodeAt(idx++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    lat += result & 1 ? ~(result >> 1) : result >> 1;

    shift = 0;
    result = 0;
    do {
      byte = encoded.charCodeAt(idx++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    lng += result & 1 ? ~(result >> 1) : result >> 1;

    points.push([lat / factor, lng / factor]);
  }
  return points;
}

function makeIcon(label: string, color: string) {
  return L.divIcon({
    className: "",
    html: `<div style="background:${color};color:#fff;border-radius:50%;width:28px;height:28px;display:flex;align-items:center;justify-content:center;font-weight:bold;font-size:14px;border:2px solid #fff;box-shadow:0 2px 4px rgba(0,0,0,.3)">${label}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

interface RouteLayerProps {
  route: PlannedRoute;
  highlightedSegment: number | null;
}

export function RouteLayer({ route, highlightedSegment }: RouteLayerProps) {
  return (
    <>
      {route.segments.map((seg, i) => {
        const isHighlighted = highlightedSegment === i;
        const isDimmed =
          highlightedSegment !== null && highlightedSegment !== i;
        const color = segmentColor(i);
        return (
          <Polyline
            key={i}
            positions={decodePolyline(seg.geometry, seg.geometry_precision)}
            pathOptions={{
              color: isHighlighted ? "#ff7f00" : color,
              weight: isHighlighted ? 10 : seg.type === "cycle" ? 7 : 6,
              dashArray: seg.type === "walk" ? "12 8" : undefined,
              opacity: isDimmed ? 0.3 : 1,
            }}
          />
        );
      })}
      {route.start_station.id !== "bus" && (
        <>
          <Marker
            position={[
              route.start_station.position.lat,
              route.start_station.position.lon,
            ]}
            icon={makeIcon("\u{1F6B2}", "#4daf4a")}
          >
            <Popup>
              Pick up: {route.start_station.name}
              <br />
              {route.start_station.nb_bikes} bikes available
            </Popup>
          </Marker>
          <Marker
            position={[
              route.end_station.position.lat,
              route.end_station.position.lon,
            ]}
            icon={makeIcon("P", "#e41a1c")}
          >
            <Popup>
              Drop off: {route.end_station.name}
              <br />
              {route.end_station.nb_empty_docks} docks available
            </Popup>
          </Marker>
        </>
      )}
    </>
  );
}
