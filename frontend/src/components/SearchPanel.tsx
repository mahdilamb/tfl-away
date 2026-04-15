import { useCallback, useEffect, useRef, useState } from "react";
import L from "leaflet";
import type { RouteMode } from "../App";
import type { Isochrone, LatLon, PlannedRoute } from "../types";
import {
  type CachedIsochrone,
  getHistory,
  removeFromHistory,
  renameEntry,
  clearHistory,
} from "../services/isochroneCache";
import { segmentColor } from "./RouteLayer";

function fmt(seconds: number): string {
  const m = Math.round(seconds / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${m % 60}m`;
}

function fmtDist(meters: number): string {
  return meters < 1000
    ? `${Math.round(meters)}m`
    : `${(meters / 1000).toFixed(1)}km`;
}

const SEGMENT_COLORS: Record<string, string> = {
  walk: "#e41a1c",
  cycle: "#377eb8",
  bus: "#4daf4a",
};

interface SearchPanelProps {
  home: LatLon | null;
  destination: LatLon | null;
  duration: number;
  onDurationChange: (min: number) => void;
  modes: string[];
  onModesChange: (modes: string[]) => void;
  maxWalkMin: number;
  onMaxWalkMinChange: (min: number) => void;
  maxChanges: number;
  onMaxChangesChange: (n: number) => void;
  isochrones: Isochrone[];
  isoLoading: boolean;
  isoError: string | null;
  route: PlannedRoute | null;
  routeLoading: boolean;
  routeError: string | null;
  routeMode: RouteMode;
  onRouteModeChange: (mode: RouteMode) => void;
  cycleRoute: PlannedRoute | null;
  busRoute: PlannedRoute | null;
  highlightedSegment: number | null;
  onSegmentHover: (index: number | null) => void;
  onLocate: (point: LatLon) => void;
  onSetHome: (point: LatLon) => void;
  onClear: () => void;
  onBackToExplore: () => void;
  onRestoreHistory: (entry: CachedIsochrone) => void;
}

async function geocode(query: string): Promise<LatLon | null> {
  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query + ", London, UK")}&format=json&limit=1`;
  const res = await fetch(url);
  const data = await res.json();
  if (data.length === 0) return null;
  return { lat: parseFloat(data[0].lat), lon: parseFloat(data[0].lon) };
}

export function SearchPanel({
  home,
  destination,
  duration,
  onDurationChange,
  modes,
  onModesChange,
  maxWalkMin,
  onMaxWalkMinChange,
  maxChanges,
  onMaxChangesChange,
  isochrones,
  isoLoading,
  isoError,
  route,
  routeLoading,
  routeError,
  routeMode,
  onRouteModeChange,
  cycleRoute,
  busRoute,
  highlightedSegment,
  onSegmentHover,
  onLocate,
  onSetHome,
  onClear,
  onBackToExplore,
  onRestoreHistory,
}: SearchPanelProps) {
  const [locating, setLocating] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchError, setSearchError] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [historyVersion, setHistoryVersion] = useState(0);
  const panelRef = useRef<HTMLDivElement>(null);

  // Prevent map interactions when clicking/scrolling inside the panel
  useEffect(() => {
    const el = panelRef.current;
    if (!el) return;
    L.DomEvent.disableClickPropagation(el);
    L.DomEvent.disableScrollPropagation(el);
  }, []);

  const [locateError, setLocateError] = useState<string | null>(null);

  const handleLocate = useCallback(() => {
    if (!navigator.geolocation) {
      setLocateError("Geolocation not supported");
      return;
    }
    setLocating(true);
    setLocateError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onLocate({ lat: pos.coords.latitude, lon: pos.coords.longitude });
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setLocateError("Location permission denied");
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setLocateError("Location unavailable");
        } else {
          setLocateError("Location request timed out");
        }
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }, [onLocate]);

  const handleSearch = useCallback(async () => {
    setSearchError(null);
    if (!searchQuery.trim()) return;
    const result = await geocode(searchQuery);
    if (!result) {
      setSearchError("Location not found");
      return;
    }
    onSetHome(result);
  }, [searchQuery, onSetHome]);

  const selectMode = (mode: string) => {
    onModesChange([mode]);
  };

  return (
    <div
      ref={panelRef}
      style={panelStyle}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 4,
        }}
      >
        <h3 style={{ margin: 0 }}>Get Away</h3>
        <div style={{ display: "flex", gap: 4 }}>
          {(
            [
              { mode: "cycle", icon: "\u{1F6B2}", title: "Cycle" },
              { mode: "bus", icon: "\u{1F68C}", title: "Bus" },
            ] as const
          ).map(({ mode, icon, title }) => (
            <button
              key={mode}
              title={title}
              onClick={() => selectMode(mode)}
              style={{
                width: 32,
                height: 32,
                borderRadius: 6,
                border: modes.includes(mode)
                  ? "2px solid #2c3e50"
                  : "2px solid #ddd",
                background: modes.includes(mode) ? "#ecf0f1" : "#fff",
                cursor: "pointer",
                fontSize: 18,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                opacity: modes.includes(mode) ? 1 : 0.4,
              }}
            >
              {icon}
            </button>
          ))}
        </div>
      </div>
      <p style={{ margin: "0 0 8px", color: "#666", fontSize: 12 }}>
        How far can you go and return?
      </p>

      {/* Home selection */}
      {!home && (
        <div style={{ marginBottom: 8 }}>
          <input
            type="text"
            placeholder="Search home location..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSearch()}
            style={inputStyle}
          />
          <div style={{ display: "flex", gap: 4, marginTop: 4 }}>
            <button onClick={handleSearch} style={btnStyle}>
              Search
            </button>
            <button
              onClick={handleLocate}
              disabled={locating}
              style={btnStyle}
            >
              {locating ? "Locating..." : "Locate me"}
            </button>
          </div>
          {(searchError || locateError) && (
            <p style={{ color: "#e74c3c", margin: "4px 0 0", fontSize: 12 }}>
              {searchError || locateError}
            </p>
          )}
          <p style={{ margin: "4px 0 0", color: "#999", fontSize: 12 }}>
            Or click the map to set home
          </p>
        </div>
      )}

      {/* Controls (always visible once home is set) */}
      {home && (
        <>
          <div style={{ fontSize: 12, color: "#666", marginBottom: 4 }}>
            Home: {home.lat.toFixed(5)}, {home.lon.toFixed(5)}
          </div>

          <div style={{ margin: "6px 0", fontSize: 12 }}>
            <label>
              Round trip: {duration} min
              <input
                type="range"
                min={10}
                max={120}
                step={5}
                value={duration}
                onChange={(e) => onDurationChange(Number(e.target.value))}
                style={{ width: "100%", marginTop: 2 }}
              />
            </label>
          </div>

          <div style={{ margin: "6px 0", fontSize: 12 }}>
            <label>
              Max walk per leg: {maxWalkMin} min
              <input
                type="range"
                min={3}
                max={30}
                value={maxWalkMin}
                onChange={(e) => onMaxWalkMinChange(Number(e.target.value))}
                style={{ width: "100%", marginTop: 2 }}
              />
            </label>
          </div>

          {modes.includes("bus") && (
            <div style={{ margin: "6px 0", fontSize: 12 }}>
              <label>
                Max bus changes: {maxChanges}
                <input
                  type="range"
                  min={0}
                  max={5}
                  value={maxChanges}
                  onChange={(e) => onMaxChangesChange(Number(e.target.value))}
                  style={{ width: "100%", marginTop: 2 }}
                />
              </label>
            </div>
          )}
        </>
      )}

      {/* Isochrone loading/error */}
      {isoLoading && (
        <p style={{ color: "#3498db", fontSize: 12 }}>
          Computing reachable area...
        </p>
      )}
      {isoError && (
        <p style={{ color: "#e74c3c", fontSize: 12 }}>{isoError}</p>
      )}

      {/* Isochrone summary */}
      {isochrones.length > 0 && !destination && (
        <div
          style={{
            marginTop: 6,
            borderTop: "1px solid #eee",
            paddingTop: 6,
          }}
        >
          {isochrones.map((iso, i) => (
            <div key={i} style={{ marginTop: 2, fontSize: 12 }}>
              <span
                style={{
                  display: "inline-block",
                  width: 10,
                  height: 10,
                  borderRadius: "50%",
                  background: SEGMENT_COLORS[iso.mode],
                  marginRight: 6,
                }}
              />
              <strong>{iso.mode}</strong>: {iso.duration_minutes.toFixed(0)} min
              each way
              {iso.station && (
                <span style={{ color: "#666" }}>
                  {" "}
                  via {iso.station.name}
                </span>
              )}
            </div>
          ))}
          <p style={{ margin: "6px 0 0", color: "#999", fontSize: 11 }}>
            Click inside the shaded area to plan a route
          </p>
        </div>
      )}

      {/* Route details (when destination clicked) */}
      {destination && (
        <div
          style={{
            marginTop: 6,
            borderTop: "1px solid #eee",
            paddingTop: 6,
          }}
        >
          {/* Route mode tabs — only show selected modes */}
          {modes.length > 0 && (
            <div style={{ display: "flex", gap: 0, marginBottom: 6 }}>
              {(["cycle", "bus"] as const)
                .filter((m) => modes.includes(m))
                .map((m, i, arr) => (
                  <button
                    key={m}
                    onClick={() => onRouteModeChange(m)}
                    style={{
                      ...btnStyle,
                      flex: 1,
                      fontSize: 12,
                      background: routeMode === m ? "#2c3e50" : "#fff",
                      color: routeMode === m ? "#fff" : "#333",
                      borderRadius:
                        arr.length === 1
                          ? "4px"
                          : i === 0
                            ? "4px 0 0 4px"
                            : "0 4px 4px 0",
                    }}
                  >
                    {m === "cycle" ? "\u{1F6B2}" : "\u{1F68C}"}{" "}
                    {m === "cycle" && cycleRoute
                      ? fmt(cycleRoute.total_duration_seconds)
                      : ""}
                    {m === "bus" && busRoute
                      ? fmt(busRoute.total_duration_seconds)
                      : ""}
                  </button>
                ))}
            </div>
          )}

          {routeLoading && (
            <p style={{ color: "#3498db", fontSize: 12 }}>Planning route...</p>
          )}
          {routeError && (
            <p style={{ color: "#e74c3c", fontSize: 12 }}>{routeError}</p>
          )}

          {route && (
            <>
              <div>
                <strong>Route: {fmt(route.total_duration_seconds)}</strong> (
                {fmtDist(route.total_distance_meters)})
              </div>
              {route.segments.map((seg, i) => (
                <div
                  key={i}
                  onMouseEnter={() => onSegmentHover(i)}
                  onMouseLeave={() => onSegmentHover(null)}
                  style={{
                    display: "flex",
                    gap: 8,
                    alignItems: "center",
                    marginTop: 3,
                    padding: "2px 4px",
                    borderRadius: 4,
                    cursor: "pointer",
                    background:
                      highlightedSegment === i
                        ? "rgba(241,196,15,0.2)"
                        : "transparent",
                  }}
                >
                  <span
                    style={{
                      display: "inline-block",
                      width: 10,
                      height: 10,
                      borderRadius: "50%",
                      background: segmentColor(i),
                    }}
                  />
                  <span style={{ fontSize: 12 }}>
                    {seg.type}
                    {seg.type === "bus" && seg.station
                      ? ` ${seg.station.name}`
                      : ""}
                    : {fmt(seg.duration_seconds)} (
                    {fmtDist(seg.distance_meters)})
                  </span>
                </div>
              ))}
              {routeMode === "cycle" && (
                <div style={{ marginTop: 4, fontSize: 11, color: "#666" }}>
                  Pick up: {route.start_station.name}
                  <br />
                  Drop off: {route.end_station.name}
                </div>
              )}
            </>
          )}

          <button
            onClick={onBackToExplore}
            style={{ ...btnStyle, marginTop: 8 }}
          >
            Back to explore
          </button>
        </div>
      )}

      {/* Clear button — always available to fully reset */}
      {home && (
        <button onClick={onClear} style={{ ...btnStyle, marginTop: 8 }}>
          Start over
        </button>
      )}

      {/* History */}
      <div
        style={{
          marginTop: 10,
          borderTop: "1px solid #eee",
          paddingTop: 6,
        }}
      >
        <button
          onClick={() => setShowHistory((v) => !v)}
          style={{
            ...btnStyle,
            width: "100%",
            fontSize: 12,
            color: "#666",
          }}
        >
          {showHistory ? "Hide history" : "History"}
        </button>
        {showHistory && (
          <HistoryList
            version={historyVersion}
            onRestore={onRestoreHistory}
            onRemove={(id) => {
              removeFromHistory(id);
              setHistoryVersion((v) => v + 1);
            }}
            onRename={(id, label) => {
              renameEntry(id, label);
              setHistoryVersion((v) => v + 1);
            }}
            onClearAll={() => {
              clearHistory();
              setHistoryVersion((v) => v + 1);
            }}
          />
        )}
      </div>
    </div>
  );
}

function HistoryList({
  version,
  onRestore,
  onRemove,
  onRename,
  onClearAll,
}: {
  version: number;
  onRestore: (entry: CachedIsochrone) => void;
  onRemove: (id: string) => void;
  onRename: (id: string, label: string) => void;
  onClearAll: () => void;
}) {
  void version;
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const history = getHistory();

  if (history.length === 0) {
    return (
      <p style={{ fontSize: 11, color: "#999", margin: "4px 0 0" }}>
        No saved explorations yet.
      </p>
    );
  }

  return (
    <div style={{ marginTop: 4 }}>
      {history.map((entry) => (
        <div
          key={entry.id}
          style={{
            display: "flex",
            alignItems: "center",
            fontSize: 11,
            padding: "3px 0",
            borderBottom: "1px solid #f5f5f5",
            gap: 2,
          }}
        >
          {editingId === entry.id ? (
            <input
              autoFocus
              value={editValue}
              onChange={(e) => setEditValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  onRename(entry.id, editValue);
                  setEditingId(null);
                } else if (e.key === "Escape") {
                  setEditingId(null);
                }
              }}
              onBlur={() => {
                onRename(entry.id, editValue);
                setEditingId(null);
              }}
              style={{
                flex: 1,
                fontSize: 11,
                border: "1px solid #ccc",
                borderRadius: 2,
                padding: "1px 4px",
              }}
            />
          ) : (
            <button
              onClick={() => onRestore(entry)}
              style={{
                background: "none",
                border: "none",
                cursor: "pointer",
                color: "#377eb8",
                fontSize: 11,
                padding: 0,
                textAlign: "left",
                flex: 1,
              }}
            >
              {entry.label}
            </button>
          )}
          <button
            onClick={() => {
              setEditValue(entry.label);
              setEditingId(entry.id);
            }}
            title="Rename"
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              color: "#999",
              fontSize: 10,
              padding: "0 3px",
            }}
          >
            ✎
          </button>
          <button
            onClick={() => onRemove(entry.id)}
            title="Remove"
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              color: "#999",
              fontSize: 11,
              padding: "0 3px",
            }}
          >
            x
          </button>
        </div>
      ))}
      <button
        onClick={onClearAll}
        style={{
          ...btnStyle,
          fontSize: 11,
          color: "#e41a1c",
          marginTop: 4,
          width: "100%",
        }}
      >
        Clear all history
      </button>
    </div>
  );
}

const panelStyle: React.CSSProperties = {
  position: "absolute",
  top: 10,
  left: 10,
  zIndex: 1000,
  background: "#fff",
  borderRadius: 8,
  padding: 16,
  boxShadow: "0 2px 8px rgba(0,0,0,0.2)",
  maxWidth: 300,
  fontSize: 14,
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "6px 8px",
  border: "1px solid #ccc",
  borderRadius: 4,
  fontSize: 13,
  boxSizing: "border-box",
};

const btnStyle: React.CSSProperties = {
  padding: "4px 12px",
  border: "1px solid #ccc",
  borderRadius: 4,
  background: "#fff",
  cursor: "pointer",
  fontSize: 13,
};
