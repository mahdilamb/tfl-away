import type { LatLon, PlannedRoute, RouteSegment } from "../types";

const TFL_JOURNEY_URL = "https://api.tfl.gov.uk/Journey/JourneyResults";

interface TflLeg {
  duration: number;
  instruction: { summary: string };
  path: { lineString: string };
  mode: { id: string };
  distance: number;
  routeOptions?: { name: string }[];
}

interface TflJourney {
  duration: number;
  legs: TflLeg[];
}

function parseTflLineString(lineString: string): [number, number][] {
  // TFL returns "[[lat,lon],[lat,lon],...]"
  try {
    const coords: [number, number][] = JSON.parse(lineString);
    return coords.map(([lat, lon]) => [lat, lon]);
  } catch {
    return [];
  }
}

function encodePolyline(points: [number, number][], precision = 6): string {
  const factor = Math.pow(10, precision);
  let encoded = "";
  let prevLat = 0;
  let prevLng = 0;

  for (const [lat, lng] of points) {
    const iLat = Math.round(lat * factor);
    const iLng = Math.round(lng * factor);
    encoded += encodeValue(iLat - prevLat);
    encoded += encodeValue(iLng - prevLng);
    prevLat = iLat;
    prevLng = iLng;
  }
  return encoded;
}

function encodeValue(value: number): string {
  let v = value < 0 ? ~(value << 1) : value << 1;
  let encoded = "";
  while (v >= 0x20) {
    encoded += String.fromCharCode((0x20 | (v & 0x1f)) + 63);
    v >>= 5;
  }
  encoded += String.fromCharCode(v + 63);
  return encoded;
}

function tflModeToSegmentType(mode: string): "walk" | "cycle" | "bus" {
  if (mode === "walking") return "walk";
  if (mode === "cycling") return "cycle";
  return "bus";
}

export async function planBusRoute(
  origin: LatLon,
  destination: LatLon,
  maxChanges?: number
): Promise<PlannedRoute> {
  const from = `${origin.lat},${origin.lon}`;
  const to = `${destination.lat},${destination.lon}`;
  const params = new URLSearchParams({
    mode: "bus,walking",
    walkingSpeed: "average",
  });
  if (maxChanges != null) {
    params.set("maxTransfers", String(maxChanges));
  }

  const resp = await fetch(`${TFL_JOURNEY_URL}/${from}/to/${to}?${params}`);
  if (!resp.ok) {
    const data = await resp.json().catch(() => null);
    throw new Error(
      data?.message ?? `TFL Journey Planner error: ${resp.status}`
    );
  }

  const data = await resp.json();
  const journeys: TflJourney[] = data.journeys ?? [];
  if (journeys.length === 0) {
    throw new Error("No bus routes found");
  }

  // Pick the fastest journey
  const best = journeys.reduce((a, b) =>
    a.duration <= b.duration ? a : b
  );

  const segments: RouteSegment[] = best.legs.map((leg) => {
    const points = parseTflLineString(leg.path.lineString);
    const segType = tflModeToSegmentType(leg.mode.id);
    const start =
      points.length > 0
        ? { lat: points[0][0], lon: points[0][1] }
        : origin;
    const end =
      points.length > 0
        ? {
            lat: points[points.length - 1][0],
            lon: points[points.length - 1][1],
          }
        : destination;

    const lineName = leg.routeOptions?.[0]?.name ?? null;

    return {
      type: segType,
      geometry: encodePolyline(points),
      geometry_precision: 6,
      distance_meters: leg.distance ?? 0,
      duration_seconds: leg.duration * 60,
      start,
      end,
      station:
        segType === "bus" && lineName
          ? {
              id: `bus-${lineName}`,
              name: lineName,
              position: start,
              nb_bikes: 0,
              nb_ebikes: 0,
              nb_empty_docks: 0,
              nb_docks: 0,
              installed: true,
              locked: false,
            }
          : null,
    };
  });

  const busChanges = segments.filter((s) => s.type === "bus").length;

  return {
    segments,
    total_distance_meters: segments.reduce(
      (sum, s) => sum + s.distance_meters,
      0
    ),
    total_duration_seconds: best.duration * 60,
    // Reuse station fields for bus info
    start_station: {
      id: "bus",
      name: `${busChanges} bus${busChanges !== 1 ? "es" : ""}`,
      position: origin,
      nb_bikes: 0,
      nb_ebikes: 0,
      nb_empty_docks: 0,
      nb_docks: 0,
      installed: true,
      locked: false,
    },
    end_station: {
      id: "bus",
      name: `${busChanges} bus${busChanges !== 1 ? "es" : ""}`,
      position: destination,
      nb_bikes: 0,
      nb_ebikes: 0,
      nb_empty_docks: 0,
      nb_docks: 0,
      installed: true,
      locked: false,
    },
  };
}
