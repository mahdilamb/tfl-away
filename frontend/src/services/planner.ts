import type { LatLon, PlannedRoute, RouteSegment, Station } from "../types";
import { route } from "./routing";
import { nearestWithBikes, nearestWithDocks } from "./stations";

export async function planRoute(
  origin: LatLon,
  destination: LatLon,
  maxWalkSeconds?: number
): Promise<PlannedRoute> {
  const [starts, ends] = await Promise.all([
    nearestWithBikes(origin),
    nearestWithDocks(destination),
  ]);

  if (starts.length === 0)
    throw new Error("No stations with available bikes found nearby");
  if (ends.length === 0)
    throw new Error("No stations with empty docks found nearby");

  let bestDur = Infinity;
  let bestSegments: RouteSegment[] | null = null;
  let bestPair: [Station, Station] | null = null;

  for (const s of starts) {
    for (const e of ends) {
      if (s.id === e.id) continue;
      const [walk1, cycle, walk2] = await Promise.all([
        route("foot", origin, s.position, "walk"),
        route("bike", s.position, e.position, "cycle"),
        route("foot", e.position, destination, "walk"),
      ]);

      if (
        maxWalkSeconds != null &&
        (walk1.duration_seconds > maxWalkSeconds ||
          walk2.duration_seconds > maxWalkSeconds)
      ) {
        continue;
      }

      const dur =
        walk1.duration_seconds +
        cycle.duration_seconds +
        walk2.duration_seconds;
      if (dur < bestDur) {
        bestDur = dur;
        bestSegments = [
          { ...walk1, station: s },
          { ...cycle, station: s },
          { ...walk2, station: e },
        ];
        bestPair = [s, e];
      }
    }
  }

  if (!bestSegments || !bestPair) {
    throw new Error(
      "No route found within walk limit. Try increasing max walk duration."
    );
  }

  return {
    segments: bestSegments,
    total_distance_meters: bestSegments.reduce(
      (sum, s) => sum + s.distance_meters,
      0
    ),
    total_duration_seconds: bestDur,
    start_station: bestPair[0],
    end_station: bestPair[1],
  };
}
