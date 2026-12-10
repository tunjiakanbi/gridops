# GridOps

A real-time operations console for distributed infrastructure: streaming telemetry, a WebGL2 network graph with about 10,000 nodes, live alerts and multiplayer presence. It's built as a portfolio project; **all data, assets and places are synthetic.**

**Live demo:** https://gridops-ten.vercel.app (telemetry server on Render's free plan: after 15 idle minutes it takes about a minute to wake, and the app runs its built-in simulator until then)

## 60-second tour

[![GridOps tour: Console, Topology, Incident replay, Globe and Plugins](docs/media/console.jpg)](docs/media/gridops-tour.mp4)

**[Watch the 60-second tour (MP4, 5 MB)](docs/media/gridops-tour.mp4)**: Console, Topology, Incident replay, Globe and Plugins, in that order.

| | |
| --- | --- |
| ![Topology: WebGL2 graph with the SUB-114 inspector open](docs/media/topology.jpg) | ![Incident replay: thermal camera, event log and timeline on one playhead](docs/media/replay.jpg) |
| ![Globe: regional grids with status markers and inter-region links](docs/media/globe.jpg) | ![Plugins: sandboxed plugin panels, permissions and activity log](docs/media/plugins.jpg) |

The video was recorded with a scripted headless browser using software WebGL, so the frame-rate readouts in it are far below what a real GPU gives. The base map was also unreachable from the recording machine, so the asset map shows its plain fallback background; the live demo loads the CARTO base map.

## Walkthrough

A five-minute path through the app, and what each step shows:

1. **Console.** Watch the feeder chart stream and the KPIs tick. Open the demo in a second window and move the mouse: each window sees the other's cursor. Click **Go to incident** on the asset map to fly to SUB-114. *Shows: WebSocket streaming, ECharts at 2 Hz without React re-renders, MapLibre + deck.gl, real-time collaboration.*
2. **Topology.** Scroll to zoom, drag to pan, type `SUB-114` in Find, then drag the force sliders. The Renderer panel shows draw calls and CPU time per frame. *Shows: a hand-written WebGL2 instanced renderer, d3-force in a Web Worker with transferable buffers, keyboard support.*
3. **Incident replay.** Press Play at 4×, click an event in the log to seek, then **Copy link to this moment** and open the link. *Shows: one clock driving canvas, list and chart, deep links, CSV export.*
4. **Globe.** Click Iberia, then Upper Midwest in the list. Upper Midwest's status follows the live Feeder A load. *Shows: react-three-fiber, a custom point-sprite shader, camera animation, a code-split route.*
5. **Plugins.** Click **Select** in Alert triage and the asset is selected across the app. Untick *Change the selected asset*, click **Select** again: the host refuses and logs it. *Shows: an SDK, sandboxed iframes, a typed message protocol, permissions and rate limiting.*
6. **Light theme.** Switch to Light in the top bar; every screen, chart and plugin follows. *Shows: design tokens shared with the Figma file.*

## How it maps to the role

| The posting asks for | Where it is |
| --- | --- |
| React, TypeScript, Tailwind | All of `apps/web`: React 19, strict TypeScript, Tailwind CSS v4 with design tokens |
| WebGL, 2D and 3D | Topology's WebGL2 renderer (`src/graph/renderer.ts`); the three.js globe (`src/globe`); deck.gl on the map |
| Streaming data visualization | Feeder chart, KPI sparklines and replay timeline (ECharts), fed over WebSocket |
| Graphs | 10k-node network graph with a worker-based force layout |
| Geospatial maps | MapLibre + deck.gl asset map; d3-geo and Natural Earth on the globe |
| Video playback | Incident replay: play, pause, step, scrub and speed control, with a simulated camera feed (canvas) kept in sync with recorded telemetry |
| Real-time collaboration | Presence and shared cursors over the WebSocket server |
| SDK | `packages/sdk` and the Plugins page |
| Performance testing | Renderer stats, frame-time chart against the 16.7 ms budget, LTTB downsampling, code-split heavy routes |
| Security | zod validation on every message, origin allowlist, rate limits, CSP, sandboxed plugins |
| Node / Express | `server`: Express, `ws`, helmet, rate limiting |
| Accessibility | WCAG 2.2 AA target, axe-clean in both themes, text alternatives for every canvas |

## What's in it

| Area | Details |
|---|---|
| **Console** | Live KPI tiles, a streaming feeder-load chart (Apache ECharts, LTTB downsampling, limit line, crosshair tooltip), an alert feed, a compact topology view, and an **asset map**: MapLibre with CARTO vector base maps per theme and deck.gl layers for ~10k assets, links, alert halos and the incident area. Selection is shared with the topology graph, and the map flies to whatever is selected. It falls back to a plain background if the base map can't load, and it's code-split. |
| **Topology** | A custom **WebGL2 renderer**. Nodes are instanced quads shaded as signed-distance circles, with outline, alert halo and selection ring, all in one draw call. Links are a second draw call, with an animated dash on backbone links to show flow. A **d3-force layout runs in a Web Worker** and streams positions back as transferable `Float32Array`s. You can pan, zoom, pick nodes, filter by type, search by id, inspect a node, tune the forces live, and watch a frame-time chart. |
| **Incident replay** | A recorded window around the latest Feeder A overload. One playhead drives every panel: a simulated thermal camera (2D canvas) that heats with the load, an event log that tracks the current event, the feeder readings, and an ECharts timeline with event markers, click-to-seek and an overview strip for zooming. Play, pause and step at 0.5× to 4×; space and arrow keys work too. "Copy link to this moment" shares a `?t=` deep link, and "Export CSV" downloads the window's data. |
| **Globe** | A react-three-fiber globe. Land is a dot grid rasterized from Natural Earth coastlines (`world-atlas`), drawn with a single point-sprite shader, plus a latitude/longitude grid and a fresnel atmosphere. Six regional grids appear as status markers (Northgate's status follows live Feeder A telemetry), with great-circle arcs between them, animated dashes and packets, and a degraded link highlighted. You can rotate and zoom, and clicking a site or its row in the list flies the camera there. The page is code-split, so three.js loads only on this route. |
| **Plugins & SDK** | `@gridops/sdk` lets third parties add panels. A plugin is a static page that runs in a sandboxed iframe (`sandbox="allow-scripts"`, opaque origin, `connect-src 'none'`). The host hands it a private `MessageChannel` and streams only what its manifest asks for and the operator grants: telemetry, alerts, or the selected asset. `selectAsset()` needs its own permission. Every request is validated, permission-checked and rate-limited, and the Plugins page logs it, refusals included. Two sample plugins ship with the app: Feeder headroom and Alert triage. The plugin-side bundle is under 5 KB with no dependencies. See [`packages/sdk`](packages/sdk). |
| **Telemetry server** | Node + Express + `ws`. It streams frames at 2 Hz and sends an hour of 1 Hz history on connect. It also serves topology over REST and broadcasts presence for shared cursors. |
| **Simulator** (`packages/sim`) | A deterministic, seeded topology and telemetry simulator. Feeder A runs an overload incident every five minutes, which raises warning, critical, load-shed and recovery alerts. The server and the browser share it: with no server, the app runs it in a Web Worker, so a static deploy still works. |
| **Design system** | The color tokens, type and components match the Figma file (*GridOps — Design System & Prototype*), with Dark and Light themes. |


## Run it

Requires Node 20 or later.

```bash
npm install
npm run dev        # telemetry server on :8787 and the web app on http://localhost:5173
```

- `npm run dev:web` runs the web app alone. It falls back to the in-browser simulator; you can also add `?sim=local` to any URL to force this.
- `npm test` runs the simulator and protocol tests (Vitest).
- `npm run typecheck` and `npm run build` cover every workspace.

## Layout

```
apps/web         React 19 + TypeScript + Vite + Tailwind CSS v4
  src/graph      WebGL2 renderer, layout worker, graph model, GraphView
  src/charts     ECharts feeder chart
  src/data       telemetry client (WebSocket with reconnect, local worker fallback)
server           Express + ws telemetry server
packages/sim     shared simulator, topology generator and wire protocol (zod)
packages/sdk     plugin SDK: client, protocol, permission rules
apps/web/public/plugins   sample plugins (plain HTML + JS)
```

## Performance notes

- One draw call for all ~10k nodes and one for all ~10k links. Per-frame CPU work is a single buffer upload.
- The force simulation never blocks the main thread. Positions arrive as transferable buffers, so there's no copying.
- The chart updates through ECharts directly, outside React rendering, and downsamples with LTTB.
- The renderer reports FPS, CPU time per frame and draw calls. The Topology page charts frame time against the 16.7 ms budget.
- When `prefers-reduced-motion` is set, the flow animation stops and the canvas redraws only when something changes.

## Security notes

- Every message off the socket is validated with zod, in both directions, with size limits. The server's WebSocket has a 1 KB max payload, a per-client token bucket and an origin allowlist (`ALLOWED_ORIGINS`).
- REST: `helmet` headers, rate limiting, strict input validation on asset ids, no `x-powered-by`.
- Plugins can't touch the host page, its storage or the network: they run sandboxed with an opaque origin under their own CSP (`default-src 'none'; connect-src 'none'`), and talk only over a private port. The host validates every plugin message with zod, enforces manifest permissions the operator can revoke, rate-limits each plugin and logs denials.
- Web: a strict Content Security Policy in `apps/web/vercel.json`, with no inline scripts (the theme bootstrap is an external file), `frame-ancestors 'none'` and a restrictive `Permissions-Policy`.

## Accessibility

The app targets WCAG 2.2 AA:

- Contrast is checked for every text token in both themes, and status is never shown by color alone.
- There's a skip link, landmarks, labelled controls and visible focus rings.
- The graph is keyboard-operable (arrows, `+`/`-`, `0` to fit, `Esc`), and selections are announced.
- Replay has a labelled range slider for the playhead with spoken time and load values, and a text description of the camera frame.
- The Globe's region list holds the same information as the 3D view and drives it from the keyboard.
- axe-core reports no WCAG 2.x A/AA violations on the Console, Topology, Replay, Globe and Plugins pages (and inside both sample plugins) in either theme. Canvas content isn't covered by automated checks, which is why the text alternatives above exist.
- The chart has a text alternative.

## Deploy

- **Web (Vercel):** set the root directory to `apps/web`. Set `VITE_WS_URL` to the server's `wss://…/ws` URL. Without it, the app runs the simulator in the browser.
- **Server (Render, Fly.io, Railway, anything that keeps WebSockets open):** build with `npm install && npm run build -w @gridops/server`, start with `npm start`. Set `ALLOWED_ORIGINS` to the web app's origin. Vercel functions don't hold WebSocket connections, which is why the server is deployed separately.

## Credits

Base maps © [CARTO](https://carto.com/attributions), map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors. Globe coastlines from [Natural Earth](https://www.naturalearthdata.com/) via `world-atlas`. Asset positions on the map are invented.

## License

MIT
