import { useCallback, useEffect, useState } from "react";
import { Map } from "./components/Map";
import { StationMarkers } from "./components/StationMarker";
import { RouteLayer } from "./components/RouteLayer";
import { IsochroneLayer } from "./components/IsochroneLayer";
import { DraggableMarker } from "./components/DraggableMarker";
import { HoverMarker } from "./components/HoverMarker";
import { SearchPanel } from "./components/SearchPanel";
import { useStations } from "./hooks/useStations";
import { useRoute } from "./hooks/useRoute";
import { useBusRoute } from "./hooks/useBusRoute";
import { useGetaway } from "./hooks/useGetaway";
import type { CachedIsochrone } from "./services/isochroneCache";
import type { LatLon, PlannedRoute } from "./types";

const DEFAULT_DURATION = 60;
const DEFAULT_MAX_WALK = 15;
const DEFAULT_MAX_CHANGES = 1;

export type RouteMode = "cycle" | "bus";

export default function App() {
  const { stations } = useStations();
  const {
    isochrones,
    loading: isoLoading,
    error: isoError,
    planGetaway,
    restoreIsochrones,
    clearGetaway,
  } = useGetaway();
  const {
    route: cycleRoute,
    loading: cycleLoading,
    error: cycleError,
    planRoute,
    clearRoute,
  } = useRoute();
  const {
    busRoute,
    loading: busLoading,
    error: busError,
    planBusRoute,
    clearBusRoute,
  } = useBusRoute();

  const [home, setHome] = useState<LatLon | null>(null);
  const [duration, setDuration] = useState(DEFAULT_DURATION);
  const [modes, setModes] = useState<string[]>(["cycle"]);
  const [maxWalkMin, setMaxWalkMin] = useState(DEFAULT_MAX_WALK);
  const [maxChanges, setMaxChanges] = useState(DEFAULT_MAX_CHANGES);

  const [destination, setDestination] = useState<LatLon | null>(null);
  const [hoverPos, setHoverPos] = useState<LatLon | null>(null);
  const [highlightedSegment, setHighlightedSegment] = useState<number | null>(
    null
  );
  const [routeMode, setRouteMode] = useState<RouteMode>("cycle");

  // Auto-sync route mode with selected transport mode
  const primaryMode = modes[0] as RouteMode | undefined;
  useEffect(() => {
    if (primaryMode) setRouteMode(primaryMode);
  }, [primaryMode]);

  const hasIsochrones = isochrones.length > 0;

  const activeRoute: PlannedRoute | null =
    routeMode === "cycle" ? cycleRoute : busRoute;
  const activeRouteLoading = routeMode === "cycle" ? cycleLoading : busLoading;
  const activeRouteError = routeMode === "cycle" ? cycleError : busError;

  const handleMapClick = useCallback(
    (point: LatLon) => {
      if (!home) {
        setHome(point);
      } else if (hasIsochrones && !destination) {
        setDestination(point);
      }
    },
    [home, hasIsochrones, destination]
  );

  const handleMouseMove = useCallback(
    (point: LatLon) => {
      if (hasIsochrones && !destination) {
        setHoverPos(point);
      }
    },
    [hasIsochrones, destination]
  );

  const hasCycle = modes.includes("cycle");
  const hasBus = modes.includes("bus");

  // Fetch isochrones — walk always included, cycle/bus based on mode
  const isoModes = [
    "walk",
    ...(hasCycle ? ["cycle"] : []),
    ...(hasBus ? ["bus"] : []),
  ];
  useEffect(() => {
    if (home) {
      planGetaway(home, duration, isoModes, maxChanges);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [home, duration, hasCycle, hasBus, maxChanges, planGetaway]);

  // Fetch routes when destination is set — only for selected modes
  useEffect(() => {
    if (home && destination) {
      if (hasCycle) planRoute(home, destination, maxWalkMin);
      if (hasBus) planBusRoute(home, destination, maxChanges);
    }
  }, [home, destination, maxWalkMin, maxChanges, hasCycle, hasBus, planRoute, planBusRoute]);

  const handleClear = useCallback(() => {
    setHome(null);
    setDestination(null);
    setHoverPos(null);
    setHighlightedSegment(null);
    clearGetaway();
    clearRoute();
    clearBusRoute();
  }, [clearGetaway, clearRoute, clearBusRoute]);

  const handleBackToExplore = useCallback(() => {
    setDestination(null);
    setHighlightedSegment(null);
    clearRoute();
    clearBusRoute();
  }, [clearRoute, clearBusRoute]);

  const handleLocate = useCallback((point: LatLon) => {
    setHome(point);
  }, []);

  const handleRestoreHistory = useCallback(
    (entry: CachedIsochrone) => {
      setDestination(null);
      setHighlightedSegment(null);
      clearRoute();
      clearBusRoute();
      setHome(entry.home);
      setDuration(entry.duration);
      setModes(entry.modes);
      restoreIsochrones(entry.isochrones);
    },
    [clearRoute, clearBusRoute, restoreIsochrones]
  );

  return (
    <Map onClick={handleMapClick} onMouseMove={handleMouseMove}>
      {hasCycle && <StationMarkers stations={stations} />}

      {home && (
        <DraggableMarker
          position={home}
          label="H"
          color="#2c3e50"
          popupText="Home (drag to move)"
          onDragEnd={setHome}
        />
      )}

      {hasIsochrones && <IsochroneLayer isochrones={isochrones} />}

      {hasIsochrones && !destination && hoverPos && (
        <HoverMarker position={hoverPos} />
      )}

      {destination && (
        <DraggableMarker
          position={destination}
          label="D"
          color="#8e44ad"
          popupText="Destination (drag to move)"
          onDragEnd={setDestination}
        />
      )}

      {activeRoute && (
        <RouteLayer
          route={activeRoute}
          highlightedSegment={highlightedSegment}
        />
      )}

      <SearchPanel
        home={home}
        destination={destination}
        duration={duration}
        onDurationChange={setDuration}
        modes={modes}
        onModesChange={setModes}
        maxWalkMin={maxWalkMin}
        onMaxWalkMinChange={setMaxWalkMin}
        maxChanges={maxChanges}
        onMaxChangesChange={setMaxChanges}
        isochrones={isochrones}
        isoLoading={isoLoading}
        isoError={isoError}
        route={activeRoute}
        routeLoading={activeRouteLoading}
        routeError={activeRouteError}
        routeMode={routeMode}
        onRouteModeChange={setRouteMode}
        cycleRoute={cycleRoute}
        busRoute={busRoute}
        highlightedSegment={highlightedSegment}
        onSegmentHover={setHighlightedSegment}
        onLocate={handleLocate}
        onSetHome={setHome}
        onClear={handleClear}
        onBackToExplore={handleBackToExplore}
        onRestoreHistory={handleRestoreHistory}
      />
    </Map>
  );
}
