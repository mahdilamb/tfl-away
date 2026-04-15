import type { LatLon, RouteSegment, SegmentType } from "../types";

const VALHALLA_URL = "https://valhalla1.openstreetmap.de";
const MAX_RETRIES = 4;
const INITIAL_BACKOFF_MS = 2000;
const MAX_CONCURRENT = 2;

const COSTING_MAP: Record<string, string> = {
  foot: "pedestrian",
  bike: "bicycle",
};

let active = 0;
const queue: (() => void)[] = [];

function acquireSemaphore(): Promise<void> {
  if (active < MAX_CONCURRENT) {
    active++;
    return Promise.resolve();
  }
  return new Promise((resolve) => queue.push(() => { active++; resolve(); }));
}

function releaseSemaphore() {
  active--;
  const next = queue.shift();
  if (next) next();
}

async function valhallaFetch(path: string, body: unknown): Promise<Response> {
  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    await acquireSemaphore();
    let resp: Response | undefined;
    try {
      resp = await fetch(`${VALHALLA_URL}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    } catch {
      // Network error — treat as rate limit, back off and retry
      releaseSemaphore();
      await new Promise((r) =>
        setTimeout(r, INITIAL_BACKOFF_MS * 2 ** attempt)
      );
      continue;
    }
    releaseSemaphore();
    if (resp.status === 429) {
      await new Promise((r) =>
        setTimeout(r, INITIAL_BACKOFF_MS * 2 ** attempt)
      );
      continue;
    }
    if (!resp.ok) throw new Error(`Valhalla error: ${resp.status}`);
    return resp;
  }
  throw new Error("Routing service unavailable — please try again shortly");
}

export async function route(
  profile: string,
  start: LatLon,
  end: LatLon,
  segmentType: SegmentType
): Promise<RouteSegment> {
  const costing = COSTING_MAP[profile];
  const body = {
    locations: [
      { lat: start.lat, lon: start.lon },
      { lat: end.lat, lon: end.lon },
    ],
    costing,
    directions_options: { units: "km" },
  };
  const resp = await valhallaFetch("/route", body);
  const data = await resp.json();
  const leg = data.trip.legs[0];
  return {
    type: segmentType,
    geometry: leg.shape,
    geometry_precision: 6,
    distance_meters: data.trip.summary.length * 1000,
    duration_seconds: data.trip.summary.time,
    start,
    end,
    station: null,
  };
}

export async function isochrone(
  costing: string,
  location: LatLon,
  minutes: number
): Promise<GeoJSON.FeatureCollection> {
  const body = {
    locations: [{ lat: location.lat, lon: location.lon }],
    costing,
    contours: [{ time: minutes }],
    polygons: true,
  };
  const resp = await valhallaFetch("/isochrone", body);
  return resp.json();
}
