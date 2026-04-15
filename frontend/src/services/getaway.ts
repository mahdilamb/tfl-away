import type { Isochrone, LatLon } from "../types";
import { planBusIsochrone } from "./busIsochrone";
import { route, isochrone } from "./routing";
import { nearestWithBikes } from "./stations";

export async function planGetaway(
  location: LatLon,
  durationMinutes: number,
  modes: string[],
  maxChanges = 1
): Promise<Isochrone[]> {
  const results: Isochrone[] = [];

  if (modes.includes("walk")) {
    const half = durationMinutes / 2;
    const geojson = await isochrone("pedestrian", location, half);
    results.push({
      mode: "walk",
      geojson,
      duration_minutes: half,
      station: null,
    });
  }

  if (modes.includes("cycle")) {
    const stations = await nearestWithBikes(location, 1);
    if (stations.length > 0) {
      const station = stations[0];
      const walkSeg = await route("foot", location, station.position, "walk");
      const cycleBudgetSeconds =
        (durationMinutes * 60 - 2 * walkSeg.duration_seconds) / 2;
      if (cycleBudgetSeconds > 60) {
        const cycleMinutes = cycleBudgetSeconds / 60;
        const geojson = await isochrone(
          "bicycle",
          station.position,
          cycleMinutes
        );
        results.push({
          mode: "cycle",
          geojson,
          duration_minutes: cycleMinutes,
          station,
        });
      }
    }
  }

  if (modes.includes("bus")) {
    const busIso = await planBusIsochrone(location, durationMinutes, maxChanges);
    if (busIso) results.push(busIso);
  }

  return results;
}
