import { FEEDER_LIMIT_MW } from '@gridops/sim';
import {
  authorize,
  parsePluginMessage,
  PROTOCOL_VERSION,
  rateLimiter,
  STREAM_PERMISSION,
  type Alert,
  type Asset,
  type HostMessage,
  type Manifest,
  type Permission,
  type PluginRequest,
  type Telemetry,
  type Theme,
} from '@gridops/sdk/host';
import { telemetry } from '../data/telemetry';
import { findNode, getGraph, graphState } from '../graph/model';
import { createStore } from '../lib/store';
import { themeStore } from '../lib/theme';

// ---------- activity log ----------
export type ActivityKind = 'connect' | 'request' | 'denied' | 'error' | 'disconnect';
export interface Activity {
  id: number;
  t: number;
  plugin: string;
  kind: ActivityKind;
  detail: string;
}
export const activity = createStore<{ items: Activity[] }>({ items: [] });
let activityId = 0;
function log(plugin: string, kind: ActivityKind, detail: string) {
  const items = [{ id: ++activityId, t: Date.now(), plugin, kind, detail }, ...activity.get().items].slice(0, 60);
  activity.set({ items });
}

// ---------- snapshots of host state, in the SDK's shapes ----------
const THEME_TOKENS = [
  '--bg-canvas', '--bg-surface', '--bg-raised', '--border-default', '--border-strong',
  '--text-primary', '--text-secondary', '--text-muted', '--text-on-accent', '--accent',
  '--status-good', '--status-warning', '--status-serious', '--status-critical',
  '--series-1', '--series-2', '--series-3',
];

function themeSnapshot(): Theme {
  const style = getComputedStyle(document.documentElement);
  const tokens: Record<string, string> = {};
  for (const k of THEME_TOKENS) tokens[k] = style.getPropertyValue(k).trim();
  return { mode: themeStore.get().theme, tokens };
}

function telemetrySnapshot(): Telemetry | null {
  const f = telemetry.get().frame;
  if (!f) return null;
  return {
    t: f.t,
    feeders: { a: f.feeders.a, b: f.feeders.b, c: f.feeders.c },
    limitMw: FEEDER_LIMIT_MW,
    gridLoadMw: f.kpis.gridLoadMw,
    gridCapacityMw: f.kpis.gridCapacityMw,
    latencyMs: f.kpis.latencyMs,
  };
}

const alertsSnapshot = (): Alert[] => telemetry.get().alerts.slice(0, 50).map(a => ({ ...a }));

function selectionSnapshot(): Asset | null {
  const i = graphState.get().selected;
  const n = i >= 0 ? getGraph().nodes[i] : undefined;
  return n ? { id: n.id, type: n.type, status: n.status, region: n.region } : null;
}

// ---------- one connection per plugin frame ----------
/**
 * Connects a sandboxed plugin iframe. The iframe has an opaque origin, so the host can't check
 * `event.origin`; instead it hands the frame a private MessagePort and only ever talks over that.
 * Everything the plugin sends is validated, permission-checked and rate-limited.
 * Returns a cleanup function.
 */
export function connectPlugin(
  frame: HTMLIFrameElement,
  manifest: Manifest,
  granted: readonly Permission[],
  onResize: (height: number) => void,
): () => void {
  const win = frame.contentWindow;
  if (!win) return () => {};
  const { port1: port, port2 } = new MessageChannel();
  const allow = rateLimiter(10, 4);
  const cleanups: (() => void)[] = [];
  let ready = false;
  let closed = false;
  let invalid = 0;

  const send = (msg: HostMessage) => {
    if (!closed) port.postMessage(msg);
  };
  const can = (p: Permission) => granted.includes(p);

  function startStreams() {
    if (can(STREAM_PERMISSION.telemetry)) {
      let lastT = -1;
      const push = () => {
        const t = telemetrySnapshot();
        if (t && t.t !== lastT) {
          lastT = t.t;
          send({ type: 'telemetry', data: t });
        }
      };
      push();
      cleanups.push(telemetry.subscribe(push));
    }
    if (can(STREAM_PERMISSION.alerts)) {
      let last: unknown = null;
      const push = () => {
        const a = telemetry.get().alerts;
        if (a !== last) {
          last = a;
          send({ type: 'alerts', data: alertsSnapshot() });
        }
      };
      push();
      cleanups.push(telemetry.subscribe(push));
    }
    if (can(STREAM_PERMISSION.selection)) {
      let last = -2;
      const push = () => {
        const s = graphState.get().selected;
        if (s !== last) {
          last = s;
          send({ type: 'selection', data: selectionSnapshot() });
        }
      };
      push();
      cleanups.push(graphState.subscribe(push));
    }
    // Theme is always available: it's presentation only, no data.
    let mode = themeStore.get().theme;
    cleanups.push(
      themeStore.subscribe(() => {
        if (themeStore.get().theme === mode) return;
        mode = themeStore.get().theme;
        // Wait a frame so the new CSS variables are applied before reading them.
        requestAnimationFrame(() => send({ type: 'theme', data: themeSnapshot() }));
      }),
    );
  }

  function handle(req: PluginRequest) {
    const reply = (ok: boolean, result?: unknown, error?: string) =>
      send({ type: 'response', id: req.id, ok, ...(result !== undefined && { result }), ...(error && { error }) });

    if (!authorize(req.method, granted)) {
      log(manifest.name, 'denied', `${req.method} needs a permission this plugin wasn't granted`);
      return reply(false, undefined, `Permission denied: ${req.method} is not allowed for this plugin`);
    }
    switch (req.method) {
      case 'selectAsset': {
        const id = req.params.id;
        if (id === null) {
          graphState.set({ selected: -1 });
          log(manifest.name, 'request', 'selectAsset(null): cleared the selection');
          return reply(true);
        }
        const i = findNode(id);
        if (i < 0) {
          log(manifest.name, 'error', `selectAsset("${id}"): no such asset`);
          return reply(false, undefined, `No asset called ${id}`);
        }
        graphState.set({ selected: i });
        log(manifest.name, 'request', `selectAsset("${id}")`);
        return reply(true);
      }
      case 'getSelection':
        log(manifest.name, 'request', 'getSelection()');
        return reply(true, selectionSnapshot());
    }
  }

  port.onmessage = e => {
    if (!allow()) {
      // Drop silently but record it once per burst.
      if (invalid++ % 20 === 0) log(manifest.name, 'denied', 'Rate limit hit: messages dropped');
      return;
    }
    const msg = parsePluginMessage(e.data);
    if (!msg) {
      if (invalid++ % 20 === 0) log(manifest.name, 'error', 'Ignored a malformed message');
      return;
    }
    if (msg.type === 'ready') {
      if (ready) return;
      ready = true;
      send({ type: 'init', protocol: PROTOCOL_VERSION, pluginId: manifest.id, granted: [...granted], theme: themeSnapshot() });
      startStreams();
      log(manifest.name, 'connect', `Connected with ${granted.length ? granted.join(', ') : 'no permissions'}`);
      return;
    }
    if (!ready) return;
    if (msg.type === 'resize') return onResize(msg.height);
    handle(msg);
  };

  // Hand the port to the frame. '*' is required because a sandboxed frame's origin is opaque;
  // the port itself is the capability, and nobody else ever receives it.
  win.postMessage({ type: 'gridops:connect' }, '*', [port2]);

  return () => {
    closed = true;
    for (const c of cleanups) c();
    port.close();
    if (ready) log(manifest.name, 'disconnect', 'Disconnected');
  };
}
