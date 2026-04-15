import { useMemo } from "react";
import { Marker } from "react-leaflet";
import L from "leaflet";
import type { LatLon } from "../types";

const hoverIcon = L.divIcon({
  className: "",
  html: `<div style="background:#8e44ad;color:#fff;border-radius:50%;width:24px;height:24px;display:flex;align-items:center;justify-content:center;font-weight:bold;font-size:16px;border:2px solid #fff;box-shadow:0 2px 4px rgba(0,0,0,.3);opacity:0.8">?</div>`,
  iconSize: [24, 24],
  iconAnchor: [12, 12],
});

interface HoverMarkerProps {
  position: LatLon;
}

export function HoverMarker({ position }: HoverMarkerProps) {
  const pos = useMemo(
    (): [number, number] => [position.lat, position.lon],
    [position.lat, position.lon]
  );
  return <Marker position={pos} icon={hoverIcon} interactive={false} />;
}
