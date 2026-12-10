import { mulberry32 } from './rng';

export type NodeType = 'core' | 'sub' | 'edge';
export type Severity = 'good' | 'warning' | 'serious' | 'critical';
export type LinkKind = 'backbone' | 'link' | 'leaf';

export interface GraphNode {
  id: string;
  type: NodeType;
  /** Index of the core router this node hangs off. */
  cluster: number;
  region: string;
  status: Severity;
}

export interface GraphLink {
  source: number;
  target: number;
  kind: LinkKind;
}

export interface Topology {
  seed: number;
  nodes: GraphNode[];
  links: GraphLink[];
}

export interface TopologyOptions {
  cores?: number;
  subsPerCore?: number;
  edgesPerSub?: number;
}

export const REGIONS = ['North ridge', 'East corridor', 'Harbor district', 'Lakeside', 'West yards', 'South basin'] as const;

const pad = (n: number, w: number) => String(n).padStart(w, '0');

/**
 * Builds a synthetic grid network: core routers on a backbone ring, substations per core,
 * and edge devices per substation. Deterministic for a given seed.
 * Defaults give roughly 10k nodes.
 */
export function generateTopology(seed = 7, options: TopologyOptions = {}): Topology {
  const rand = mulberry32(seed);
  const cores = options.cores ?? 24;
  const subsPerCore = options.subsPerCore ?? 13;
  const edgesPerSub = options.edgesPerSub ?? 32;

  const nodes: GraphNode[] = [];
  const links: GraphLink[] = [];

  for (let c = 0; c < cores; c++) {
    nodes.push({ id: `CORE-${pad(c + 1, 2)}`, type: 'core', cluster: c, region: REGIONS[c % REGIONS.length]!, status: 'good' });
  }
  for (let c = 0; c < cores; c++) {
    links.push({ source: c, target: (c + 1) % cores, kind: 'backbone' });
    if (c % 4 === 0) links.push({ source: c, target: (c + 5) % cores, kind: 'backbone' });
  }

  let subId = 100;
  let edgeId = 5000;
  for (let c = 0; c < cores; c++) {
    for (let s = 0; s < subsPerCore; s++) {
      const subIndex = nodes.length;
      nodes.push({ id: `SUB-${subId++}`, type: 'sub', cluster: c, region: REGIONS[c % REGIONS.length]!, status: 'good' });
      links.push({ source: c, target: subIndex, kind: 'link' });
      const count = Math.max(4, edgesPerSub + Math.floor((rand() - 0.5) * 10));
      for (let e = 0; e < count; e++) {
        const edgeIndex = nodes.length;
        nodes.push({ id: `EDGE-${edgeId++}`, type: 'edge', cluster: c, region: REGIONS[c % REGIONS.length]!, status: 'good' });
        links.push({ source: subIndex, target: edgeIndex, kind: 'leaf' });
      }
    }
  }

  // A handful of unhealthy assets. SUB-114 is the incident asset used across the app.
  const byId = new Map(nodes.map((n, i) => [n.id, i]));
  const mark = (id: string, status: Severity) => {
    const i = byId.get(id);
    if (i !== undefined) nodes[i]!.status = status;
  };
  mark('SUB-114', 'critical');
  mark('SUB-131', 'serious');
  mark('SUB-187', 'warning');
  for (const n of nodes) {
    if (n.type !== 'edge') continue;
    const r = rand();
    if (r < 0.0005) n.status = 'critical';
    else if (r < 0.0012) n.status = 'serious';
    else if (r < 0.0025) n.status = 'warning';
  }

  return { seed, nodes, links };
}

export function topologyStats(t: Topology) {
  const count = (type: NodeType) => t.nodes.filter(n => n.type === type).length;
  return {
    nodes: t.nodes.length,
    links: t.links.length,
    cores: count('core'),
    subs: count('sub'),
    edges: count('edge'),
    alerting: t.nodes.filter(n => n.status !== 'good').length,
  };
}
