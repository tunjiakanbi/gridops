import { generateTopology, type GraphNode, type Topology } from '@gridops/sim';
import { createStore } from '../lib/store';
import type { LayoutIn, LayoutOut, LayoutParams } from './layout.worker';

/**
 * Shared graph state: topology, live layout positions and selection.
 * One layout worker serves every view, so switching pages keeps the layout.
 */
export const KIND = { backbone: 0, link: 1, leaf: 2 } as const;

export interface GraphModelState {
  ready: boolean;
  selected: number; // node index or -1
  hovered: number;
  params: LayoutParams;
  visible: { core: boolean; sub: boolean; edge: boolean; healthyLinks: boolean; alertingOnly: boolean };
  layoutTickMs: number;
  settled: boolean;
}

export interface GraphData {
  topology: Topology;
  nodes: GraphNode[];
  links: Int32Array; // source, target pairs
  kinds: Uint8Array;
  adjacency: number[][];
  positions: Float32Array; // latest layout positions
  version: number; // bumps on every position update
}

export const graphState = createStore<GraphModelState>({
  ready: false,
  selected: -1,
  hovered: -1,
  params: { linkDistance: 1, repulsion: -220, gravity: 0.08 },
  visible: { core: true, sub: true, edge: true, healthyLinks: true, alertingOnly: false },
  layoutTickMs: 0,
  settled: false,
});

let data: GraphData | null = null;
let worker: Worker | null = null;
const positionListeners = new Set<() => void>();

function seedPositions(t: Topology): Float32Array {
  // Start from a structured guess (cores on a ring, substations around cores) so the force layout settles fast.
  const pos = new Float32Array(t.nodes.length * 2);
  const cores = t.nodes.filter(n => n.type === 'core').length;
  const R = 1100;
  const subCount = new Map<number, number>();
  const parent = new Int32Array(t.nodes.length).fill(-1);
  for (const l of t.links) if (l.kind !== 'backbone') parent[l.target] = l.source;
  let s = 1;
  const rand = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  t.nodes.forEach((n, i) => {
    if (n.type === 'core') {
      const a = (n.cluster / cores) * Math.PI * 2;
      pos[i * 2] = Math.cos(a) * R;
      pos[i * 2 + 1] = Math.sin(a) * R * 0.75;
    } else {
      const p = parent[i]!;
      const k = (subCount.get(p) ?? 0) + 1;
      subCount.set(p, k);
      const a = k * 2.399 + rand() * 0.4;
      const d = n.type === 'sub' ? 90 + rand() * 40 : 18 + rand() * 14;
      pos[i * 2] = pos[p * 2]! + Math.cos(a) * d;
      pos[i * 2 + 1] = pos[p * 2 + 1]! + Math.sin(a) * d;
    }
  });
  return pos;
}

export function getGraph(): GraphData {
  if (data) return data;
  const topology = generateTopology(7);
  const links = new Int32Array(topology.links.length * 2);
  const kinds = new Uint8Array(topology.links.length);
  const adjacency: number[][] = topology.nodes.map(() => []);
  topology.links.forEach((l, i) => {
    links[i * 2] = l.source;
    links[i * 2 + 1] = l.target;
    kinds[i] = KIND[l.kind];
    adjacency[l.source]!.push(l.target);
    adjacency[l.target]!.push(l.source);
  });
  data = { topology, nodes: topology.nodes, links, kinds, adjacency, positions: seedPositions(topology), version: 0 };

  worker = new Worker(new URL('./layout.worker.ts', import.meta.url), { type: 'module' });
  worker.onerror = e => console.error('Layout worker failed:', e.message);
  worker.onmessage = (e: MessageEvent<LayoutOut>) => {
    if (!data || e.data.type !== 'positions') return;
    data.positions = e.data.positions;
    data.version++;
    const settled = e.data.alpha === 0;
    const st = graphState.get();
    if (!st.ready || st.settled !== settled || Math.abs(st.layoutTickMs - e.data.tickMs) > 2) {
      graphState.set({ ready: true, settled, layoutTickMs: e.data.tickMs });
    }
    for (const l of positionListeners) l();
  };
  const init: LayoutIn = {
    type: 'init',
    count: topology.nodes.length,
    links: links.slice(),
    kinds: kinds.slice(),
    seedPositions: data.positions.slice(),
    params: graphState.get().params,
  };
  worker.postMessage(init);
  return data;
}

export function onPositions(listener: () => void) {
  positionListeners.add(listener);
  return () => positionListeners.delete(listener);
}

export function setLayoutParams(params: Partial<LayoutParams>) {
  const next = { ...graphState.get().params, ...params };
  graphState.set({ params: next, settled: false });
  worker?.postMessage({ type: 'params', params: next } satisfies LayoutIn);
}

export function reheat() {
  graphState.set({ settled: false });
  worker?.postMessage({ type: 'reheat' } satisfies LayoutIn);
}

export function findNode(id: string): number {
  const g = getGraph();
  const q = id.trim().toUpperCase();
  return g.nodes.findIndex(n => n.id === q);
}
