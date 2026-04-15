import { useCallback, useState } from "react";
import { planRoute } from "../services/planner";
import type { LatLon, PlannedRoute } from "../types";

export function useRoute() {
  const [route, setRoute] = useState<PlannedRoute | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const plan = useCallback(
    async (origin: LatLon, destination: LatLon, maxWalkMin?: number) => {
      setLoading(true);
      setError(null);
      try {
        setRoute(
          await planRoute(
            origin,
            destination,
            maxWalkMin ? maxWalkMin * 60 : undefined
          )
        );
      } catch (e) {
        setError(e instanceof Error ? e.message : "Route planning failed");
        setRoute(null);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const clearRoute = useCallback(() => {
    setRoute(null);
    setError(null);
  }, []);

  return { route, loading, error, planRoute: plan, clearRoute };
}
