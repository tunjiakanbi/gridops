/**
 * Force-directed layout for ~10k nodes, off the main thread.
 * Posts node positions as a transferable Float32Array (x, y per node).
 */
import { forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationNodeDatum } from 'd3-force';

export interface LayoutParams {
  linkDistance: number; // multiplier, 1 = default
  repulsion: number; // many-body strength for substations and cores
  gravity: number; // pull toward the center
}

export type LayoutIn =
  | { type: 'init'; count: number; links: Int32Array; kinds: Uint8Array; seedPositions: Float32Array; params: LayoutParams }
  | { type: 'params'; params: LayoutParams }
  | { type: 'reheat' };

export type LayoutOut = { type: 'positions'; positions: Float32Array; alpha: number; tickMs: number };

interface N extends SimulationNodeDatum {
  kind: number; // 0 core, 1 sub, 2 edge (derived from links)
}
interface L {
  source: number | N;
  target: number | N;
  kind: number; // 0 backbone, 1 link, 2 leaf
}

const post = (msg: LayoutOut, transfer: Transferable[]) =>
  (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(msg, transfer);

let sim: ReturnType<typeof forceSimulation<N>> | null = null;
let nodes: N[] = [];
let links: L[] = [];
let params: LayoutParams = { linkDistance: 1, repulsion: -220, gravity: 0.08 };
let lastPost = 0;
let tickStart = 0;

const BASE_DISTANCE = [520, 70, 16];

function applyForces() {
  if (!sim) return;
  sim
    .force(
      'link',
      forceLink<N, L>(links)
        .distance(l => BASE_DISTANCE[l.kind]! * params.linkDistance)
        .strength(l => (l.kind === 0 ? 0.08 : l.kind === 1 ? 0.6 : 0.9))
        .iterations(1),
    )
    .force(
      'charge',
      forceManyBody<N>()
        .strength(n => (n.kind === 2 ? -6 : params.repulsion))
        .theta(0.95)
        .distanceMax(900),
    )
    .force('x', forceX<N>(0).strength(params.gravity * 0.05))
    .force('y', forceY<N>(0).strength(params.gravity * 0.05));
}

function emit(alpha: number) {
  const now = performance.now();
  if (now - lastPost < 30 && alpha > 0.02) return;
  lastPost = now;
  const positions = new Float32Array(nodes.length * 2);
  for (let i = 0; i < nodes.length; i++) {
    positions[i * 2] = nodes[i]!.x ?? 0;
    positions[i * 2 + 1] = nodes[i]!.y ?? 0;
  }
  post({ type: 'positions', positions, alpha, tickMs: now - tickStart }, [positions.buffer]);
}

self.onmessage = (e: MessageEvent<LayoutIn>) => {
  const msg = e.data;
  if (msg.type === 'init') {
    params = msg.params;
    nodes = Array.from({ length: msg.count }, (_, i) => ({ kind: 2, x: msg.seedPositions[i * 2], y: msg.seedPositions[i * 2 + 1] }));
    links = [];
    for (let i = 0; i < msg.kinds.length; i++) {
      const s = msg.links[i * 2]!;
      const t = msg.links[i * 2 + 1]!;
      const kind = msg.kinds[i]!;
      links.push({ source: s, target: t, kind });
      if (kind === 0) nodes[s]!.kind = nodes[t]!.kind = 0;
      if (kind === 1) nodes[t]!.kind = 1;
    }
    sim = forceSimulation<N>(nodes).alpha(0.35).alphaDecay(0.03).velocityDecay(0.45);
    applyForces();
    sim.on('tick', () => {
      emit(sim!.alpha());
      tickStart = performance.now();
    });
    sim.on('end', () => emit(0));
    tickStart = performance.now();
  } else if (msg.type === 'params') {
    params = msg.params;
    applyForces();
    sim?.alpha(0.4).restart();
  } else if (msg.type === 'reheat') {
    sim?.alpha(0.5).restart();
  }
};
