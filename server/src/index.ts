import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { WebSocket, WebSocketServer } from 'ws';
import {
  MAX_CLIENT_MESSAGE_BYTES,
  Simulator,
  generateTopology,
  parseClientMessage,
  topologyStats,
  type Peer,
  type ServerMessage,
} from '@gridops/sim';

const PORT = Number(process.env.PORT ?? 8787);
const SEED = 7;
const HISTORY_MINUTES = 60;
const TICK_MS = 500;
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS ?? 'http://localhost:5173,http://127.0.0.1:5173')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean);

const originAllowed = (origin: string | undefined) => !origin || ALLOWED_ORIGINS.includes('*') || ALLOWED_ORIGINS.includes(origin);

// ---------- REST ----------
const app = express();
app.disable('x-powered-by');
app.use(helmet());
app.use(rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: 'draft-8', legacyHeaders: false }));
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && originAllowed(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  next();
});

const topology = generateTopology(SEED);
const topologyJson = JSON.stringify(topology);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, clients: wss.clients.size, uptimeS: Math.round(process.uptime()) });
});
app.get('/api/topology', (_req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.type('json').send(topologyJson);
});
app.get('/api/topology/stats', (_req, res) => {
  res.json(topologyStats(topology));
});
app.get('/api/assets/:id', (req, res) => {
  const id = String(req.params.id).toUpperCase();
  if (!/^[A-Z]{3,4}-\d{2,5}$/.test(id)) {
    res.status(400).json({ error: 'Invalid asset id' });
    return;
  }
  const index = topology.nodes.findIndex(n => n.id === id);
  if (index < 0) {
    res.status(404).json({ error: 'Not found' });
    return;
  }
  const neighbors = topology.links
    .filter(l => l.source === index || l.target === index)
    .map(l => topology.nodes[l.source === index ? l.target : l.source]!.id);
  res.json({ ...topology.nodes[index], degree: neighbors.length, neighbors: neighbors.slice(0, 50) });
});

// ---------- WebSocket ----------
const server = createServer(app);
const wss = new WebSocketServer({
  server,
  path: '/ws',
  maxPayload: MAX_CLIENT_MESSAGE_BYTES,
  verifyClient: (info, done) => done(originAllowed(info.origin), 403, 'Origin not allowed'),
});

interface Client {
  id: string;
  alive: boolean;
  tokens: number;
  peer?: Peer;
}
const clients = new Map<WebSocket, Client>();

const { sim, history } = Simulator.withHistory(SEED, Date.now(), HISTORY_MINUTES);
let recentAlerts = history.alerts;

const send = (ws: WebSocket, msg: ServerMessage) => {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
};
const broadcast = (msg: ServerMessage) => {
  const data = JSON.stringify(msg);
  for (const ws of clients.keys()) if (ws.readyState === WebSocket.OPEN) ws.send(data);
};

let presenceDirty = false;
const broadcastPresence = () => {
  if (!presenceDirty) return;
  presenceDirty = false;
  const peers = [...clients.values()].flatMap(c => (c.peer ? [c.peer] : []));
  broadcast({ type: 'presence', peers });
};

// Keep a rolling hour of 1 Hz samples so new clients get a full chart immediately.
const samples = history.samples;
let lastSampleSecond = samples.at(-1)?.t ?? 0;

wss.on('connection', ws => {
  const client: Client = { id: randomUUID(), alive: true, tokens: 20 };
  clients.set(ws, client);
  send(ws, { type: 'hello', seed: SEED, serverTime: Date.now(), you: client.id });
  send(ws, { type: 'history', samples, alerts: recentAlerts });

  ws.on('pong', () => (client.alive = true));
  ws.on('message', (data, isBinary) => {
    // Token bucket: at most ~20 messages per second per client.
    if (client.tokens <= 0) return;
    client.tokens -= 1;
    if (isBinary) return;
    const msg = parseClientMessage(data.toString());
    if (!msg) return;
    if (msg.type === 'presence') {
      client.peer = { id: client.id, name: msg.name, color: hashColor(client.id), x: msg.x, y: msg.y, view: msg.view };
      presenceDirty = true;
    }
  });
  ws.on('close', () => {
    clients.delete(ws);
    presenceDirty = true;
  });
});

function hashColor(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return Math.abs(h) % 8;
}

setInterval(() => {
  const { frame, alerts } = sim.step(Date.now());
  if (frame.t > lastSampleSecond) {
    lastSampleSecond = frame.t;
    samples.push(frame.feeders);
    if (samples.length > HISTORY_MINUTES * 60) samples.shift();
  }
  broadcast({ type: 'telemetry', frame });
  if (alerts.length) {
    recentAlerts = [...recentAlerts, ...alerts].slice(-25);
    broadcast({ type: 'alerts', alerts });
  }
  broadcastPresence();
}, TICK_MS);

// Refill rate-limit buckets and drop dead connections.
setInterval(() => {
  for (const c of clients.values()) c.tokens = 20;
}, 1000);
setInterval(() => {
  for (const [ws, c] of clients) {
    if (!c.alive) {
      ws.terminate();
      continue;
    }
    c.alive = false;
    ws.ping();
  }
}, 30_000);

server.listen(PORT, () => {
  console.log(`GridOps telemetry server on http://localhost:${PORT} (ws path /ws)`);
  console.log(`Allowed origins: ${ALLOWED_ORIGINS.join(', ')}`);
});
