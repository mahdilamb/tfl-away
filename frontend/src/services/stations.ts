import { latLngToCell, gridDisk } from "h3-js";
import type { LatLon, Station } from "../types";

const TFL_BIKEPOINT_URL = "https://api.tfl.gov.uk/BikePoint";
const H3_RESOLUTION = 9;
const CACHE_TTL_MS = 60_000;
const EARTH_RADIUS_M = 6_371_000;

function haversine(a: LatLon, b: LatLon): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const lat1 = toRad(a.lat),
    lon1 = toRad(a.lon);
  const lat2 = toRad(b.lat),
    lon2 = toRad(b.lon);
  const dlat = lat2 - lat1,
    dlon = lon2 - lon1;
  const h =
    Math.sin(dlat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dlon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function parseStation(raw: Record<string, unknown>): Station {
  const props: Record<string, string> = {};
  for (const p of (raw.additionalProperties as { key: string; value: string }[]) ?? []) {
    props[p.key] = p.value;
  }
  return {
    id: raw.id as string,
    name: raw.commonName as string,
    position: { lat: raw.lat as number, lon: raw.lon as number },
    nb_bikes: parseInt(props.NbBikes ?? "0"),
    nb_ebikes: parseInt(props.NbEBikes ?? "0"),
    nb_empty_docks: parseInt(props.NbEmptyDocks ?? "0"),
    nb_docks: parseInt(props.NbDocks ?? "0"),
    installed: props.Installed === "true",
    locked: props.Locked === "true",
  };
}

let cachedStations: Station[] = [];
let hexIndex: Map<string, Station[]> = new Map();
let lastFetch = 0;

function buildIndex(stations: Station[]) {
  hexIndex = new Map();
  for (const s of stations) {
    const h = latLngToCell(s.position.lat, s.position.lon, H3_RESOLUTION);
    const list = hexIndex.get(h) ?? [];
    list.push(s);
    hexIndex.set(h, list);
  }
}

export async function getStations(): Promise<Station[]> {
  if (Date.now() - lastFetch < CACHE_TTL_MS && cachedStations.length > 0) {
    return cachedStations;
  }
  const resp = await fetch(TFL_BIKEPOINT_URL);
  if (!resp.ok) throw new Error(`TFL API error: ${resp.status}`);
  const data = await resp.json();
  cachedStations = data.map(parseStation);
  buildIndex(cachedStations);
  lastFetch = Date.now();
  return cachedStations;
}

function nearest(
  point: LatLon,
  n: number,
  predicate: (s: Station) => boolean
): Station[] {
  const originHex = latLngToCell(point.lat, point.lon, H3_RESOLUTION);
  const candidates: [number, Station][] = [];
  const seen = new Set<string>();

  for (let k = 0; k < 6; k++) {
    for (const hexId of gridDisk(originHex, k)) {
      for (const s of hexIndex.get(hexId) ?? []) {
        if (!seen.has(s.id) && predicate(s)) {
          seen.add(s.id);
          candidates.push([haversine(point, s.position), s]);
        }
      }
    }
    if (candidates.length >= n) break;
  }

  candidates.sort((a, b) => a[0] - b[0]);
  return candidates.slice(0, n).map(([, s]) => s);
}

export async function nearestWithBikes(
  point: LatLon,
  n = 2
): Promise<Station[]> {
  await getStations();
  return nearest(
    point,
    n,
    (s) => s.installed && !s.locked && s.nb_bikes > 0
  );
}

export async function nearestWithDocks(
  point: LatLon,
  n = 2
): Promise<Station[]> {
  await getStations();
  return nearest(
    point,
    n,
    (s) => s.installed && !s.locked && s.nb_empty_docks > 0
  );
}
