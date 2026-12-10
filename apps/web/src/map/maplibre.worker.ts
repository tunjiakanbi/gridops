// MapLibre's web worker, bundled by Vite so it resolves in dev and production builds.
// MapLibre marks its dist files as side-effect free, so a bare import would be tree-shaken
// away in production. Import the worker class and start it if MapLibre's own startup was dropped.
import MaplibreWorker from 'maplibre-gl/dist/maplibre-gl-worker.mjs';

const scope = self as unknown as { worker?: unknown };
if (!scope.worker) scope.worker = new MaplibreWorker(self);
