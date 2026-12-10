import {
  parseServerMessage,
  ServerMessageSchema,
  type AlertEvent,
  type FeederSample,
  type Peer,
  type ServerMessage,
  type TelemetryFrame,
} from '@gridops/sim';
import { createStore, useStore } from '../lib/store';

export type Connection = 'connecting' | 'live' | 'local';

/** One hour of 1 Hz samples, kept as parallel arrays for cheap chart updates. */
const MAX_SAMPLES = 3600;
const SPARK = 60;

export interface TelemetryState {
  connection: Connection;
  me: string;
  t: number[];
  a: number[];
  b: number[];
  c: number[];
  frame: TelemetryFrame | null;
  alerts: AlertEvent[];
  sparks: { online: number[]; latency: number[]; load: number[] };
  peers: Peer[];
  /** Increments on every sample so subscribers can cheaply detect changes. */
  version: number;
}

export const telemetry = createStore<TelemetryState>({
  connection: 'connecting',
  me: '',
  t: [],
  a: [],
  b: [],
  c: [],
  frame: null,
  alerts: [],
  sparks: { online: [], latency: [], load: [] },
  peers: [],
  version: 0,
});

export const useTelemetry = <S>(selector: (s: TelemetryState) => S) => useStore(telemetry, selector);

const push = (arr: number[], v: number, max: number) => {
  arr.push(v);
  if (arr.length > max) arr.splice(0, arr.length - max);
};

function addSample(s: TelemetryState, f: FeederSample) {
  const last = s.t[s.t.length - 1];
  if (last !== undefined && f.t <= last) return false;
  push(s.t, f.t, MAX_SAMPLES);
  push(s.a, f.a, MAX_SAMPLES);
  push(s.b, f.b, MAX_SAMPLES);
  push(s.c, f.c, MAX_SAMPLES);
  return true;
}

function handle(msg: ServerMessage) {
  const s = telemetry.get();
  switch (msg.type) {
    case 'hello':
      telemetry.set({ me: msg.you });
      break;
    case 'history': {
      s.t.length = s.a.length = s.b.length = s.c.length = 0;
      for (const f of msg.samples) addSample(s, f);
      telemetry.set({ alerts: [...msg.alerts].reverse(), version: s.version + 1 });
      break;
    }
    case 'telemetry': {
      const f = msg.frame;
      const added = addSample(s, f.feeders);
      if (added) {
        push(s.sparks.online, f.kpis.assetsOnline, SPARK);
        push(s.sparks.latency, f.kpis.latencyMs, SPARK);
        push(s.sparks.load, (f.kpis.gridLoadMw / f.kpis.gridCapacityMw) * 100, SPARK);
      }
      telemetry.set({ frame: f, version: s.version + (added ? 1 : 0) });
      break;
    }
    case 'alerts':
      telemetry.set({ alerts: [...[...msg.alerts].reverse(), ...s.alerts].slice(0, 50) });
      break;
    case 'presence':
      telemetry.set({ peers: msg.peers.filter(p => p.id !== s.me) });
      break;
  }
}

// ---------- transport ----------
let socket: WebSocket | null = null;
let worker: Worker | null = null;
let started = false;
let probeTimer = 0;

const forcedLocal = () => new URLSearchParams(location.search).get('sim') === 'local';

function wsUrl() {
  const configured = import.meta.env.VITE_WS_URL as string | undefined;
  if (configured) return configured;
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
}

function startLocal() {
  if (!worker) {
    worker = new Worker(new URL('./sim.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent) => {
      const parsed = ServerMessageSchema.safeParse(e.data);
      if (parsed.success) handle(parsed.data);
    };
  }
  telemetry.set({ connection: 'local' });
  // Keep trying the server in the background: a sleeping host (free tiers) wakes within a minute or so.
  if (!forcedLocal()) scheduleProbe(5_000);
}

function stopLocal() {
  worker?.terminate();
  worker = null;
}

/** Wires a socket that has opened: it becomes the live source and replaces the local simulator. */
function goLive(ws: WebSocket) {
  window.clearTimeout(probeTimer);
  stopLocal();
  socket = ws;
  telemetry.set({ connection: 'live' });
  ws.onmessage = e => {
    if (typeof e.data !== 'string') return;
    const msg = parseServerMessage(e.data); // the server sends hello + history first, which resets the charts
    if (msg) handle(msg);
  };
  ws.onclose = () => {
    if (socket !== ws) return;
    socket = null;
    telemetry.set({ connection: 'connecting' });
    window.setTimeout(() => connect(0), 1000);
  };
}

/**
 * Opens a socket. If it doesn't open within `timeoutMs`, or closes before opening, calls `onFail`.
 * Messages are only handled once the socket is live, so a slow attempt never mixes with local data.
 */
function attempt(timeoutMs: number, onFail: () => void) {
  let ws: WebSocket;
  try {
    ws = new WebSocket(wsUrl());
  } catch {
    onFail();
    return;
  }
  let opened = false;
  const timer = window.setTimeout(() => {
    if (!opened) ws.close();
  }, timeoutMs);
  ws.onopen = () => {
    opened = true;
    window.clearTimeout(timer);
    goLive(ws);
  };
  ws.onclose = () => {
    window.clearTimeout(timer);
    if (!opened) onFail();
  };
}

function connect(tries: number) {
  // Two quick tries, then fall back to the local simulator (which keeps probing for the server).
  attempt(2500, () => (tries >= 1 ? startLocal() : window.setTimeout(() => connect(tries + 1), 1000)));
}

let probeDelay = 5_000;
function scheduleProbe(delay: number) {
  window.clearTimeout(probeTimer);
  probeDelay = delay;
  probeTimer = window.setTimeout(() => {
    if (document.hidden) {
      scheduleProbe(probeDelay); // don't wake the server for a background tab
      return;
    }
    // A long timeout lets this request itself wake a sleeping server.
    attempt(45_000, () => scheduleProbe(Math.min(probeDelay * 2, 60_000)));
  }, delay);
}

/** Starts streaming. Add ?sim=local to the URL to skip the server. */
export function startTelemetry() {
  if (started) return;
  started = true;
  if (forcedLocal()) startLocal();
  else connect(0);
}

let lastPresence = 0;
export function sendPresence(x: number, y: number, view: 'console' | 'topology' | 'replay' | 'globe' | 'plugins') {
  const now = performance.now();
  if (!socket || socket.readyState !== WebSocket.OPEN || now - lastPresence < 80) return;
  lastPresence = now;
  socket.send(JSON.stringify({ type: 'presence', name: displayName(), x, y, view }));
}

let name = '';
export function displayName() {
  if (name) return name;
  try {
    name = localStorage.getItem('gridops-name') ?? '';
    if (!name) {
      name = `Guest ${Math.floor(100 + Math.random() * 900)}`;
      localStorage.setItem('gridops-name', name);
    }
  } catch {
    name = `Guest ${Math.floor(100 + Math.random() * 900)}`;
  }
  return name;
}
