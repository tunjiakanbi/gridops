# @gridops/sdk

A small typed SDK for GridOps plugins: third-party panels that run inside GridOps.

## How it works

1. A plugin is a static page under `/plugins/<id>/` with a `manifest.json` that lists the permissions it needs.
2. GridOps loads it in an iframe with `sandbox="allow-scripts"`. The frame has an opaque origin, so it can't read the host page, its cookies or storage, and its own CSP blocks network access.
3. When the frame loads, the host posts it a private `MessagePort`. All traffic goes over that port.
4. The host validates every message with zod, checks it against the permissions the operator granted, rate-limits it and logs it. Refusals come back to the plugin as a `GridOpsError`.

## Permissions

| Permission | Gives the plugin |
| --- | --- |
| `telemetry:read` | The `telemetry` stream: feeder loads, the feeder limit, grid load and latency |
| `alerts:read` | The `alerts` stream: the latest 50 alerts |
| `selection:read` | The `selection` stream and `getSelection()` |
| `selection:write` | `selectAsset(id)` |

The theme (dark or light, plus color tokens as CSS variables) is always sent.

## Usage

```html
<script src="/plugins/sdk/gridops-sdk.js"></script>
<script src="main.js"></script>
```

```js
const gridops = await GridOpsSDK.connect();

gridops.on('telemetry', t => console.log(t.feeders.a, t.limitMw));
gridops.on('alerts', alerts => render(alerts));

if (gridops.can('selection:write')) {
  await gridops.selectAsset('SUB-114');
}
```

`connect()` applies the host theme to the plugin page and resizes the panel to fit its content. Pass `{ applyTheme: false }` or `{ autoResize: false }` to turn either off.

From TypeScript, import from `@gridops/sdk`. The host side (zod schemas, `parseManifest`, `parsePluginMessage`) is `@gridops/sdk/host`.

## Manifest

```json
{
  "id": "alert-triage",
  "name": "Alert triage",
  "version": "1.0.0",
  "description": "Ranks assets by their worst recent alert and selects one in GridOps.",
  "author": "GridOps samples",
  "entry": "/plugins/alert-triage/index.html",
  "permissions": ["alerts:read", "selection:read", "selection:write"],
  "height": 300
}
```

## Build and test

```sh
npm run build -w @gridops/sdk   # writes apps/web/public/plugins/sdk/gridops-sdk.js
npm run test -w @gridops/sdk
```
