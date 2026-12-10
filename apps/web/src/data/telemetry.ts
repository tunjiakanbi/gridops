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

function wsUrl() {
  const configured = import.meta.env.VITE_WS_URL as string | undefined;
  if (configured) return configured;
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
}

function startLocal() {
  if (worker) return;
  socket?.close();
  socket = null;
  worker = new Worker(new URL('./sim.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (e: MessageEvent) => {
    const parsed = ServerMessageSchema.safeParse(e.data);
    if (parsed.success) handle(parsed.data);
  };
  telemetry.set({ connection: 'local' });
}

function connect(attempt = 0) {
  if (worker) return;
  const ws = new WebSocket(wsUrl());
  socket = ws;
  let opened = false;
  const timeout = window.setTimeout(() => {
    if (!opened) ws.close();
  }, 2500);

  ws.onopen = () => {
    opened = true;
    window.clearTimeout(timeout);
    telemetry.set({ connection: 'live' });
  };
  ws.onmessage = e => {
    if (typeof e.data !== 'string') return;
    const msg = parseServerMessage(e.data);
    if (msg) handle(msg);
  };
  ws.onclose = () => {
    window.clearTimeout(timeout);
    if (socket !== ws) return;
    // Never reached the server: run the simulator locally so the app still works as a static site.
    if (!opened && attempt >= 1) {
      startLocal();
      return;
    }
    telemetry.set({ connection: 'connecting' });
    window.setTimeout(() => connect(opened ? 0 : attempt + 1), Math.min(8000, 1000 * 2 ** attempt));
  };
}

/** Starts streaming. Add ?sim=local to the URL to skip the server. */
export function startTelemetry() {
  if (started) return;
  started = true;
  if (new URLSearchParams(location.search).get('sim') === 'local') startLocal();
  else connect();
}

let lastPresence = 0;
export function sendPresence(x: number, y: number, view: 'console' | 'topology' | 'replay' | 'globe') {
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
