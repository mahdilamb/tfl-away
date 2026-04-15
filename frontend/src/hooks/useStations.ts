import { useCallback, useEffect, useState } from "react";
import { getStations } from "../services/stations";
import type { Station } from "../types";

const REFRESH_MS = 60_000;

export function useStations() {
  const [stations, setStations] = useState<Station[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setStations(await getStations());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load stations");
    }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, REFRESH_MS);
    return () => clearInterval(id);
  }, [load]);

  return { stations, error };
}
