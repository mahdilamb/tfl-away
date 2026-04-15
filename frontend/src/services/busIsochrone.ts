import type { Isochrone, LatLon } from "../types";

const TFL_BASE = "https://api.tfl.gov.uk";
const AVG_BUS_MINUTES_PER_STOP = 2;
const WALK_SPEED_M_PER_MIN = 80;
const EARTH_RADIUS_M = 6_371_000;

interface TflStop {
  naptanId: string;
  commonName: string;
  lat: number;
  lon: number;
  lines: { id: string; name: string }[];
}

interface TflSequenceStop {
  name: string;
  lat: number;
  lon: number;
  stationId: string;
}

function haversine(a: LatLon, b: LatLon): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const lat1 = toRad(a.lat), lon1 = toRad(a.lon);
  const lat2 = toRad(b.lat), lon2 = toRad(b.lon);
  const dlat = lat2 - lat1, dlon = lon2 - lon1;
  const h = Math.sin(dlat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dlon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function destinationPoint(origin: LatLon, bearingDeg: number, distanceM: number): LatLon {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const lat1 = toRad(origin.lat);
  const lon1 = toRad(origin.lon);
  const brng = toRad(bearingDeg);
  const d = distanceM / EARTH_RADIUS_M;
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(brng));
  const lon2 = lon1 + Math.atan2(Math.sin(brng) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2));
  return { lat: toDeg(lat2), lon: toDeg(lon2) };
}

function circlePoints(center: LatLon, radiusM: number, n = 16): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const bearing = (360 / n) * i;
    const p = destinationPoint(center, bearing, radiusM);
    pts.push([p.lon, p.lat]); // GeoJSON is [lon, lat]
  }
  pts.push(pts[0]); // close ring
  return pts;
}

async function fetchNearbyStops(location: LatLon, radiusM: number): Promise<TflStop[]> {
  const url = `${TFL_BASE}/StopPoint?lat=${location.lat}&lon=${location.lon}&stopTypes=NaptanPublicBusCoachTram&radius=${radiusM}`;
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`TFL StopPoint error: ${resp.status}`);
  const data = await resp.json();
  return data.stopPoints ?? [];
}

async function fetchLineStops(lineId: string, direction: string): Promise<TflSequenceStop[]> {
  const url = `${TFL_BASE}/Line/${lineId}/Route/Sequence/${direction}`;
  const resp = await fetch(url);
  if (!resp.ok) return [];
  const data = await resp.json();
  const seqs = data.stopPointSequences ?? [];
  return seqs.length > 0 ? seqs[0].stopPoint ?? [] : [];
}

interface ReachableStop {
  lat: number;
  lon: number;
  remainingWalkMinutes: number;
}

export async function planBusIsochrone(
  location: LatLon,
  durationMinutes: number,
  maxChanges: number
): Promise<Isochrone | null> {
  const halfBudget = durationMinutes / 2;

  // Step 1: Find nearby bus stops (within ~800m walk ≈ 10 min)
  const walkRadiusM = Math.min(WALK_SPEED_M_PER_MIN * Math.min(halfBudget, 10) , 800);
  const nearbyStops = await fetchNearbyStops(location, walkRadiusM);
  if (nearbyStops.length === 0) return null;

  // Step 2: Collect unique lines
  const lineSet = new Map<string, string>(); // id -> name
  for (const stop of nearbyStops) {
    for (const line of stop.lines) {
      lineSet.set(line.id, line.name);
    }
  }

  // Step 3: For each line, get stop sequences and find reachable stops
  const reachable: ReachableStop[] = [];
  const seenStops = new Set<string>();

  // Add the home point itself as walkable
  reachable.push({ lat: location.lat, lon: location.lon, remainingWalkMinutes: halfBudget });

  const lineIds = [...lineSet.keys()].slice(0, 15); // cap to avoid too many requests
  const sequences = await Promise.all(
    lineIds.flatMap((id) => [
      fetchLineStops(id, "outbound"),
      fetchLineStops(id, "inbound"),
    ])
  );

  for (const nearbyStop of nearbyStops) {
    const walkToStopMin = haversine(location, { lat: nearbyStop.lat, lon: nearbyStop.lon }) / WALK_SPEED_M_PER_MIN / 60;

    for (let seqIdx = 0; seqIdx < sequences.length; seqIdx++) {
      const stops = sequences[seqIdx];
      // Find the boarding stop in this sequence
      const boardIdx = stops.findIndex(
        (s) => s.stationId === nearbyStop.naptanId || haversine({ lat: s.lat, lon: s.lon }, { lat: nearbyStop.lat, lon: nearbyStop.lon }) < 100
      );
      if (boardIdx < 0) continue;

      // Travel along the route from the boarding stop
      for (let i = boardIdx + 1; i < stops.length; i++) {
        const busStops = i - boardIdx;
        const busTimeMin = busStops * AVG_BUS_MINUTES_PER_STOP;
        const totalTimeMin = walkToStopMin + busTimeMin;

        if (totalTimeMin >= halfBudget) break;

        const stopKey = `${stops[i].lat.toFixed(4)},${stops[i].lon.toFixed(4)}`;
        if (seenStops.has(stopKey)) continue;
        seenStops.add(stopKey);

        const remainingWalkMin = halfBudget - totalTimeMin;
        reachable.push({
          lat: stops[i].lat,
          lon: stops[i].lon,
          remainingWalkMinutes: remainingWalkMin,
        });
      }
    }
  }

  // For changes: if maxChanges > 0, we could do another pass from the far stops
  // but that would require O(stops * lines) more API calls — skip for now
  // The single-ride reachable set is already useful

  if (reachable.length < 3) return null;

  // Step 4: Build GeoJSON — union of circles around each reachable stop
  // Approximate with a convex hull of all circle edge points
  const allPoints: [number, number][] = [];
  for (const stop of reachable) {
    const walkRadiusM = stop.remainingWalkMinutes * WALK_SPEED_M_PER_MIN;
    if (walkRadiusM > 50) {
      allPoints.push(...circlePoints({ lat: stop.lat, lon: stop.lon }, walkRadiusM, 12));
    } else {
      allPoints.push([stop.lon, stop.lat]);
    }
  }

  // Compute convex hull
  const hull = convexHull(allPoints);
  if (hull.length < 3) return null;

  const geojson: GeoJSON.FeatureCollection = {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: {},
        geometry: {
          type: "Polygon",
          coordinates: [hull],
        },
      },
    ],
  };

  return {
    mode: "bus",
    geojson,
    duration_minutes: halfBudget,
    station: null,
  };
}

// Simple convex hull (Graham scan) for [lon, lat] points
function convexHull(points: [number, number][]): [number, number][] {
  if (points.length < 3) return points;

  // Find lowest point (min lat, then min lon)
  const sorted = [...points].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const pivot = sorted[0];

  // Sort by polar angle from pivot
  const rest = sorted.slice(1).sort((a, b) => {
    const angleA = Math.atan2(a[1] - pivot[1], a[0] - pivot[0]);
    const angleB = Math.atan2(b[1] - pivot[1], b[0] - pivot[0]);
    return angleA - angleB || (Math.hypot(a[0] - pivot[0], a[1] - pivot[1]) - Math.hypot(b[0] - pivot[0], b[1] - pivot[1]));
  });

  const stack: [number, number][] = [pivot];
  for (const p of rest) {
    while (stack.length > 1) {
      const a = stack[stack.length - 2];
      const b = stack[stack.length - 1];
      const cross = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
      if (cross <= 0) stack.pop();
      else break;
    }
    stack.push(p);
  }

  stack.push(stack[0]); // close ring
  return stack;
}
