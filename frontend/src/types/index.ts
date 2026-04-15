export interface LatLon {
  lat: number;
  lon: number;
}

export interface Station {
  id: string;
  name: string;
  position: LatLon;
  nb_bikes: number;
  nb_ebikes: number;
  nb_empty_docks: number;
  nb_docks: number;
  installed: boolean;
  locked: boolean;
}

export type SegmentType = "walk" | "cycle" | "bus";

export interface RouteSegment {
  type: SegmentType;
  geometry: string;
  geometry_precision: number;
  distance_meters: number;
  duration_seconds: number;
  start: LatLon;
  end: LatLon;
  station: Station | null;
}

export interface PlannedRoute {
  segments: RouteSegment[];
  total_distance_meters: number;
  total_duration_seconds: number;
  start_station: Station;
  end_station: Station;
}

export interface Isochrone {
  mode: SegmentType;
  geojson: GeoJSON.FeatureCollection;
  duration_minutes: number;
  station: Station | null;
}

