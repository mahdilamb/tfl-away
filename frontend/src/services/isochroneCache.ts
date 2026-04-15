import type { Isochrone, LatLon } from "../types";

export interface CachedIsochrone {
  id: string;
  home: LatLon;
  duration: number;
  modes: string[];
  isochrones: Isochrone[];
  timestamp: number;
  label: string;
}

const STORAGE_KEY = "santander-isochrone-history";
const MAX_ENTRIES = 20;

function makeId(home: LatLon, duration: number, modes: string[]): string {
  return `${home.lat.toFixed(5)},${home.lon.toFixed(5)}_${duration}_${modes.sort().join("+")}`;
}

function makeLabel(home: LatLon, duration: number): string {
  return `${home.lat.toFixed(4)}, ${home.lon.toFixed(4)} (${duration}m)`;
}

function load(): CachedIsochrone[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function save(entries: CachedIsochrone[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_ENTRIES)));
}

// ~50m tolerance for fuzzy location matching (geolocation jitter)
const FUZZY_TOLERANCE_DEG = 0.0005;

function isNearby(a: LatLon, b: LatLon): boolean {
  return (
    Math.abs(a.lat - b.lat) < FUZZY_TOLERANCE_DEG &&
    Math.abs(a.lon - b.lon) < FUZZY_TOLERANCE_DEG
  );
}

export function getCached(
  home: LatLon,
  duration: number,
  modes: string[]
): Isochrone[] | null {
  // Try exact match first
  const id = makeId(home, duration, modes);
  const sortedModes = [...modes].sort().join("+");
  const entries = load();
  const exact = entries.find((e) => e.id === id);
  if (exact) return exact.isochrones;

  // Fuzzy match — same duration+modes but nearby location
  const fuzzy = entries.find(
    (e) =>
      e.duration === duration &&
      [...e.modes].sort().join("+") === sortedModes &&
      isNearby(e.home, home)
  );
  return fuzzy?.isochrones ?? null;
}

export function putCached(
  home: LatLon,
  duration: number,
  modes: string[],
  isochrones: Isochrone[]
) {
  const id = makeId(home, duration, modes);
  const entries = load().filter((e) => e.id !== id);
  entries.unshift({
    id,
    home,
    duration,
    modes,
    isochrones,
    timestamp: Date.now(),
    label: makeLabel(home, duration),
  });
  save(entries);
}

export function getHistory(): CachedIsochrone[] {
  return load();
}

export function removeFromHistory(id: string) {
  save(load().filter((e) => e.id !== id));
}

export function renameEntry(id: string, newLabel: string) {
  const entries = load();
  const entry = entries.find((e) => e.id === id);
  if (entry) {
    entry.label = newLabel;
    save(entries);
  }
}

export function clearHistory() {
  localStorage.removeItem(STORAGE_KEY);
}
