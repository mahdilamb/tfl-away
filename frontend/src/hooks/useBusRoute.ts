import { useCallback, useState } from "react";
import { planBusRoute } from "../services/bus";
import type { LatLon, PlannedRoute } from "../types";

export function useBusRoute() {
  const [busRoute, setBusRoute] = useState<PlannedRoute | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const plan = useCallback(
    async (origin: LatLon, destination: LatLon, maxChanges?: number) => {
      setLoading(true);
      setError(null);
      try {
        setBusRoute(await planBusRoute(origin, destination, maxChanges));
      } catch (e) {
        setError(e instanceof Error ? e.message : "Bus route planning failed");
        setBusRoute(null);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const clearBusRoute = useCallback(() => {
    setBusRoute(null);
    setError(null);
  }, []);

  return { busRoute, loading, error, planBusRoute: plan, clearBusRoute };
}
