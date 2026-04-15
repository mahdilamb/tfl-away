import "leaflet/dist/leaflet.css";
import {
  LayersControl,
  MapContainer,
  TileLayer,
  useMapEvents,
} from "react-leaflet";
import type { LatLon } from "../types";

const LONDON_CENTER: [number, number] = [51.505, -0.09];

interface MapProps {
  onClick: (point: LatLon) => void;
  onMouseMove?: (point: LatLon) => void;
  children?: React.ReactNode;
}

function EventHandler({
  onClick,
  onMouseMove,
}: {
  onClick: (point: LatLon) => void;
  onMouseMove?: (point: LatLon) => void;
}) {
  useMapEvents({
    click(e) {
      onClick({ lat: e.latlng.lat, lon: e.latlng.lng });
    },
    mousemove(e) {
      onMouseMove?.({ lat: e.latlng.lat, lon: e.latlng.lng });
    },
  });
  return null;
}

export function Map({ onClick, onMouseMove, children }: MapProps) {
  return (
    <MapContainer
      center={LONDON_CENTER}
      zoom={13}
      style={{ height: "100vh", width: "100%" }}
    >
      <LayersControl position="topright">
        <LayersControl.BaseLayer name="CyclOSM">
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://www.cyclosm.org/">CyclOSM</a>'
            url="https://{s}.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png"
          />
        </LayersControl.BaseLayer>
        <LayersControl.BaseLayer checked name="Light">
          <TileLayer
            attribution='&copy; <a href="https://carto.com/">CARTO</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
          />
        </LayersControl.BaseLayer>
        <LayersControl.BaseLayer name="Satellite">
          <TileLayer
            attribution="Tiles &copy; Esri"
            url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
          />
        </LayersControl.BaseLayer>
      </LayersControl>
      <EventHandler onClick={onClick} onMouseMove={onMouseMove} />
      {children}
    </MapContainer>
  );
}
