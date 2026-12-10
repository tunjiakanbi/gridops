import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { GraphView, type GraphStats } from '../graph/GraphView';
import { findNode, getGraph, graphState, reheat, setLayoutParams, type GraphModelState } from '../graph/model';
import { useStore } from '../lib/store';
import { IconCheck, IconSearch } from '../ui/icons';
import { Button, Panel, StatusBadge } from '../ui/primitives';

export function TopologyPage() {
  const [stats, setStats] = useState<GraphStats | null>(null);
  const [frames, setFrames] = useState<number[]>([]);
  const onStats = (s: GraphStats) => {
    setStats(s);
    setFrames(f => [...f.slice(-39), s.frameMs]);
  };

  return (
    <div className="grid h-full min-h-[760px] gap-4 lg:grid-cols-[280px_minmax(0,1fr)_320px]">
      <h1 className="sr-only">Topology</h1>
      <Controls stats={stats} frames={frames} />
      <section aria-label="Graph canvas" className="relative min-h-[520px] overflow-hidden rounded-[10px] border border-line bg-surface">
        <GraphView
          className="absolute inset-0"
          onStats={onStats}
          label="Interactive network graph. Drag to pan, scroll or use plus and minus to zoom, 0 to fit, Escape to clear the selection."
        />
        <FindNode />
      </section>
      <Inspector />
    </div>
  );
}

function FindNode() {
  const [q, setQ] = useState('');
  const [error, setError] = useState('');
  return (
    <form
      className="absolute left-4 top-4 flex items-center gap-2"
      onSubmit={e => {
        e.preventDefault();
        const i = findNode(q);
        setError(i < 0 ? `No asset called ${q.trim().toUpperCase() || '…'}` : '');
        if (i >= 0) graphState.set({ selected: i });
      }}
    >
      <label className="flex h-8 w-56 items-center gap-2 rounded-md border border-line bg-raised px-2.5 text-fg-3 focus-within:border-accent">
        <IconSearch />
        <span className="sr-only">Find node by id</span>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Find node, e.g. SUB-114" className="min-w-0 flex-1 bg-transparent text-xs text-fg placeholder:text-fg-3 focus:outline-none" />
      </label>
      <Button type="submit">Find</Button>
      <Button onClick={reheat}>Re-run layout</Button>
      <span role="status" className="rounded bg-surface px-1 text-xs text-critical">
        {error}
      </span>
    </form>
  );
}

function Controls({ stats, frames }: { stats: GraphStats | null; frames: number[] }) {
  const params = useStore(graphState, s => s.params);
  const visible = useStore(graphState, s => s.visible);
  const tickMs = useStore(graphState, s => s.layoutTickMs);
  const settled = useStore(graphState, s => s.settled);
  const counts = useMemo(() => {
    const g = getGraph();
    const c = { core: 0, sub: 0, edge: 0, alerting: 0 };
    for (const n of g.nodes) {
      c[n.type]++;
      if (n.status !== 'good') c.alerting++;
    }
    return c;
  }, []);

  const toggle = (key: keyof GraphModelState['visible']) => graphState.set({ visible: { ...visible, [key]: !visible[key] } });

  return (
    <aside aria-label="Graph controls" className="overflow-auto rounded-[10px] border border-line bg-surface">
      <Section title="Force layout">
        <Slider label="Link distance" value={params.linkDistance} min={0.4} max={2} step={0.05} format={v => `${v.toFixed(2)}×`} onChange={v => setLayoutParams({ linkDistance: v })} />
        <Slider label="Repulsion" value={-params.repulsion} min={40} max={600} step={10} format={v => `-${v}`} onChange={v => setLayoutParams({ repulsion: -v })} />
        <Slider label="Gravity" value={params.gravity} min={0} max={0.4} step={0.01} format={v => v.toFixed(2)} onChange={v => setLayoutParams({ gravity: v })} />
        <p className="text-xs text-fg-2">
          Simulation runs in a Web Worker · {settled ? 'settled' : `${tickMs.toFixed(1)} ms per tick`}
        </p>
      </Section>
      <Section title="Filter">
        <Check label="Core routers" count={counts.core} dot="bg-accent" on={visible.core} onChange={() => toggle('core')} />
        <Check label="Substations" count={counts.sub} dot="bg-s1" on={visible.sub} onChange={() => toggle('sub')} />
        <Check label="Edge devices" count={counts.edge} dot="bg-fg-3" on={visible.edge} onChange={() => toggle('edge')} />
        <Check label="Healthy links" count={getGraph().kinds.length} dot="bg-line-strong" on={visible.healthyLinks} onChange={() => toggle('healthyLinks')} />
        <Check label="Highlight alerting" count={counts.alerting} dot="bg-critical" on={visible.alertingOnly} onChange={() => toggle('alertingOnly')} />
      </Section>
      <Section title="Renderer">
        <dl className="grid grid-cols-[1fr_auto] gap-y-2.5 text-xs">
          <Row k="Nodes" v={stats ? stats.nodes.toLocaleString() : '—'} />
          <Row k="Links" v={stats ? stats.links.toLocaleString() : '—'} />
          <Row k="Draw calls" v={stats ? String(stats.drawCalls) : '—'} />
          <Row k="Frame rate" v={stats ? `${stats.fps} fps` : '—'} />
          <Row k="CPU per frame" v={stats ? `${stats.frameMs.toFixed(2)} ms` : '—'} />
        </dl>
        <FrameBars values={frames} />
        <p className="text-xs text-fg-2">CPU time per frame (ms). The dashed line is the 16.7 ms budget for 60 fps.</p>
      </Section>
    </aside>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 border-b border-line p-4 last:border-b-0">
      <h2 className="caption">{title}</h2>
      {children}
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <>
      <dt className="text-fg-2">{k}</dt>
      <dd className="mono text-right">{v}</dd>
    </>
  );
}

function Slider({ label, value, min, max, step, format, onChange }: { label: string; value: number; min: number; max: number; step: number; format: (v: number) => string; onChange: (v: number) => void }) {
  const id = `slider-${label.replace(/\s+/g, '-').toLowerCase()}`;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex justify-between text-xs">
        <label htmlFor={id} className="text-fg-2">
          {label}
        </label>
        <span className="mono">{format(value)}</span>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value))} className="w-full accent-[var(--accent)]" />
    </div>
  );
}

function Check({ label, count, dot, on, onChange }: { label: string; count: number; dot: string; on: boolean; onChange: () => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2">
      <input type="checkbox" checked={on} onChange={onChange} className="peer sr-only" />
      <span aria-hidden="true" className={`grid size-4 place-items-center rounded peer-focus-visible:outline-2 peer-focus-visible:outline-accent ${on ? 'bg-accent text-on-accent' : 'border-[1.5px] border-line-strong'}`}>
        {on && <IconCheck className="size-3" />}
      </span>
      <span aria-hidden="true" className={`size-2 rounded-full ${dot}`} />
      <span className="flex-1">{label}</span>
      <span className="mono text-fg-3">{count.toLocaleString()}</span>
    </label>
  );
}

function FrameBars({ values }: { values: number[] }) {
  const w = 248;
  const h = 64;
  const max = 20;
  const bw = w / 40;
  const budgetY = h - (16.7 / max) * h;
  return (
    <svg width="100%" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`CPU time per frame, latest ${values.at(-1)?.toFixed(2) ?? 0} ms`}>
      <line x1="0" y1={h - 0.5} x2={w} y2={h - 0.5} stroke="var(--chart-axis)" />
      {values.map((v, i) => {
        const bh = Math.max(1, (Math.min(v, max) / max) * h);
        return <rect key={i} x={i * bw + 1} y={h - bh} width={bw - 2} height={bh} rx="1" fill="var(--series-1)" />;
      })}
      <line x1="0" y1={budgetY} x2={w} y2={budgetY} stroke="var(--text-muted)" strokeDasharray="3 3" />
    </svg>
  );
}

function Inspector() {
  const selected = useStore(graphState, s => s.selected);
  const navigate = useNavigate();
  const g = getGraph();
  const node = selected >= 0 ? g.nodes[selected] : undefined;
  const neighbors = node ? g.adjacency[selected]!.map(i => g.nodes[i]!) : [];

  return (
    <Panel id="inspector" title="Inspector" bodyClassName="overflow-auto">
      {!node ? (
        <p className="p-4 text-fg-2">Select a node on the canvas, or find one by id, to see its details.</p>
      ) : (
        <div className="divide-y divide-line">
          <div className="space-y-1.5 p-4">
            <div className="flex items-center gap-2.5">
              <h3 className="text-xl font-semibold">{node.id}</h3>
              <StatusBadge status={node.status} />
            </div>
            <p className="text-fg-2">
              {node.type === 'core' ? 'Core router' : node.type === 'sub' ? 'Substation' : 'Edge device'} · {node.region}
            </p>
          </div>
          <dl className="grid grid-cols-[1fr_auto] gap-y-2.5 p-4 text-xs">
            <Row k="Type" v={node.type === 'core' ? 'Core router' : node.type === 'sub' ? 'Substation' : 'Edge device'} />
            <Row k="Region" v={node.region} />
            <Row k="Cluster" v={g.nodes[node.cluster]?.id ?? '—'} />
            <Row k="Links" v={String(neighbors.length)} />
          </dl>
          <div className="p-4">
            <h4 className="mb-2.5 text-sm font-semibold">Connected assets</h4>
            <ul className="space-y-2">
              {neighbors.slice(0, 8).map(n => (
                <li key={n.id}>
                  <button type="button" onClick={() => graphState.set({ selected: findNode(n.id) })} className="flex w-full items-center justify-between gap-2 rounded px-1 py-0.5 text-left hover:bg-raised">
                    <span className="mono font-medium">{n.id}</span>
                    <StatusBadge status={n.status} />
                  </button>
                </li>
              ))}
              {neighbors.length > 8 && <li className="text-xs text-fg-3">and {neighbors.length - 8} more</li>}
            </ul>
          </div>
          <div className="flex gap-2 p-4">
            <Button variant="primary" className="flex-1" onClick={() => navigate('/replay')}>
              Open in replay
            </Button>
            <Button className="flex-1" onClick={() => graphState.set({ selected: -1 })}>
              Clear
            </Button>
          </div>
        </div>
      )}
    </Panel>
  );
}
