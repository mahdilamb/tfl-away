import { useCallback, useState } from "react";
import { planGetaway } from "../services/getaway";
import { getCached, putCached } from "../services/isochroneCache";
import type { Isochrone, LatLon } from "../types";

export function useGetaway() {
  const [isochrones, setIsochrones] = useState<Isochrone[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const plan = useCallback(
    async (location: LatLon, durationMinutes: number, modes: string[], maxChanges = 1) => {
      // Check cache first
      const cached = getCached(location, durationMinutes, modes);
      if (cached) {
        setIsochrones(cached);
        setError(null);
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const result = await planGetaway(location, durationMinutes, modes, maxChanges);
        setIsochrones(result);
        putCached(location, durationMinutes, modes, result);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Getaway planning failed");
        setIsochrones([]);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const restoreIsochrones = useCallback((isochrones: Isochrone[]) => {
    setIsochrones(isochrones);
    setError(null);
  }, []);

  const clearGetaway = useCallback(() => {
    setIsochrones([]);
    setError(null);
  }, []);

  return {
    isochrones,
    loading,
    error,
    planGetaway: plan,
    restoreIsochrones,
    clearGetaway,
  };
}
