# TFL Away

How far can you get from home and return in time? A client-side web app that shows reachable areas from any point in London using Santander Cycles and TFL buses.

**[Live Demo](https://mahdilamb.github.io/tfl-away/)**

## Features

- **Isochrone mapping** -- see how far you can walk, cycle (Santander bikes), or travel by bus within a round-trip time budget
- **Route planning** -- click anywhere inside the reachable area to get turn-by-turn directions back home
- **Mode toggle** -- switch between cycle and bus, each with its own constraints (max walk per leg, max bus changes)
- **Docking station availability** -- live bike/dock counts from TFL, with H3 spatial indexing for fast nearest-station lookups
- **Multiple map layers** -- Light (CARTO), CyclOSM, Satellite (Esri)
- **History** -- cached isochrones stored in localStorage, renameable, revisitable
- **Fully client-side** -- no backend; calls TFL, Valhalla, and Nominatim APIs directly from the browser

## How it works

1. Set a home point (click map, search, or geolocate)
2. Isochrones appear showing reachable area for the selected mode
3. Hover inside the shaded area to preview destinations
4. Click to plan a route (walk + cycle or walk + bus)

### APIs used (all public, no keys required)

| API | Purpose |
|-----|---------|
| [TFL BikePoint](https://api.tfl.gov.uk/BikePoint) | Santander Cycles station locations and live availability |
| [TFL StopPoint](https://api.tfl.gov.uk/StopPoint) | Bus stop locations and route data |
| [TFL Journey Planner](https://api.tfl.gov.uk/Journey) | Bus route planning |
| [Valhalla](https://valhalla1.openstreetmap.de) | Walking/cycling route and isochrone computation |
| [Nominatim](https://nominatim.openstreetmap.org) | Place name geocoding |

## Development

```bash
cd frontend
yarn install
yarn dev
```

Opens at `http://localhost:5173/tfl-away/`.

## Deploy

Pushes to `main` auto-deploy to GitHub Pages via the included workflow.

To build manually:

```bash
cd frontend
yarn build
```

Static output in `frontend/dist/`.

## Tech stack

- React 19, TypeScript, Vite
- Leaflet / react-leaflet
- H3-js for hexagonal spatial indexing
- ColorBrewer palettes
