import { useMemo, useRef } from "react";
import { Marker, Popup } from "react-leaflet";
import L from "leaflet";
import type { LatLon } from "../types";

function makeIcon(label: string, color: string) {
  return L.divIcon({
    className: "",
    html: `<div style="background:${color};color:#fff;border-radius:50%;width:28px;height:28px;display:flex;align-items:center;justify-content:center;font-weight:bold;font-size:14px;border:2px solid #fff;box-shadow:0 2px 4px rgba(0,0,0,.3)">${label}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

interface DraggableMarkerProps {
  position: LatLon;
  label: string;
  color: string;
  popupText: string;
  onDragEnd: (pos: LatLon) => void;
}

export function DraggableMarker({
  position,
  label,
  color,
  popupText,
  onDragEnd,
}: DraggableMarkerProps) {
  const markerRef = useRef<L.Marker>(null);
  const icon = useMemo(() => makeIcon(label, color), [label, color]);

  const eventHandlers = useMemo(
    () => ({
      dragend() {
        const marker = markerRef.current;
        if (marker) {
          const { lat, lng } = marker.getLatLng();
          onDragEnd({ lat, lon: lng });
        }
      },
    }),
    [onDragEnd]
  );

  return (
    <Marker
      position={[position.lat, position.lon]}
      icon={icon}
      draggable
      eventHandlers={eventHandlers}
      ref={markerRef}
    >
      <Popup>{popupText}</Popup>
    </Marker>
  );
}
