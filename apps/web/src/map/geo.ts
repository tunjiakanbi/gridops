import { mulberry32 } from '@gridops/sim';
import { getGraph } from '../graph/model';

/** Center of the synthetic Northgate network (Minneapolis–St. Paul). Asset positions are invented. */
export const CENTER: [number, number] = [-93.17, 44.96];

export interface GeoIndex {
  /** lon, lat per node */
  positions: Float32Array;
  /** Convex hull of the incident cluster (the core that serves SUB-114). */
  incidentHull: [number, number][];
}

let cache: GeoIndex | null = null;

/**
 * Lays the topology out geographically: cores on a ring around the center,
 * substations around their core, edge devices around their substation.
 */
export function geoIndex(): GeoIndex {
  if (cache) return cache;
  const g = getGraph();
  const rand = mulberry32(42);
  const n = g.nodes.length;
  const positions = new Float32Array(n * 2);
  const parent = new Int32Array(n).fill(-1);
  for (let i = 0; i < g.kinds.length; i++) if (g.kinds[i] !== 0) parent[g.links[i * 2 + 1]!] = g.links[i * 2]!;
  const cores = g.nodes.filter(x => x.type === 'core').length;
  const children = new Map<number, number>();
  const lonScale = 1 / Math.cos((CENTER[1] * Math.PI) / 180);

  g.nodes.forEach((node, i) => {
    let lon: number, lat: number;
    if (node.type === 'core') {
      const a = (node.cluster / cores) * Math.PI * 2 + (rand() - 0.5) * 0.2;
      const r = 0.16 + rand() * 0.14;
      lon = CENTER[0] + Math.cos(a) * r * lonScale;
      lat = CENTER[1] + Math.sin(a) * r;
    } else {
      const p = parent[i]!;
      const k = (children.get(p) ?? 0) + 1;
      children.set(p, k);
      const a = k * 2.399 + rand() * 0.6;
      const r = node.type === 'sub' ? 0.025 + rand() * 0.03 : 0.002 + Math.sqrt(rand()) * 0.006;
      lon = positions[p * 2]! + Math.cos(a) * r * lonScale;
      lat = positions[p * 2 + 1]! + Math.sin(a) * r;
    }
    positions[i * 2] = lon;
    positions[i * 2 + 1] = lat;
  });

  const incident = g.nodes.findIndex(x => x.id === 'SUB-114');
  const cluster = g.nodes[incident]!.cluster;
  const pts: [number, number][] = [];
  g.nodes.forEach((x, i) => {
    if (x.cluster === cluster && x.type !== 'edge') pts.push([positions[i * 2]!, positions[i * 2 + 1]!]);
  });
  cache = { positions, incidentHull: hull(pts) };
  return cache;
}

/** Monotone-chain convex hull, padded slightly outward. */
function hull(points: [number, number][]): [number, number][] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: [number, number], a: [number, number], b: [number, number]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: [number, number][] = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper: [number, number][] = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i]!;
    while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, q) <= 0) upper.pop();
    upper.push(q);
  }
  const h = lower.slice(0, -1).concat(upper.slice(0, -1));
  const cx = h.reduce((s, q) => s + q[0], 0) / h.length;
  const cy = h.reduce((s, q) => s + q[1], 0) / h.length;
  return h.map(([x, y]) => [cx + (x - cx) * 1.25, cy + (y - cy) * 1.25]);
}
