import { useEffect, useMemo, useRef, useState } from 'react';
import { FEEDER_LIMIT_MW, type Severity } from '@gridops/sim';
import { useTelemetry } from '../data/telemetry';
import { ARCS, SITES, createFleetSim, siteById } from '../globe/data';
import { GlobeScene, type GlobeApi, type GlobeColors } from '../globe/GlobeScene';
import { cssVar } from '../lib/store';
import { prefersReducedMotion, useTheme } from '../lib/theme';
import { IconFit, IconMinus, IconPlus } from '../ui/icons';
import { Button, Chip, LegendSwatch, Panel, STATUS_DOT, StatusBadge } from '../ui/primitives';

const RANK: Record<Severity, number> = { critical: 0, serious: 1, warning: 2, good: 3 };
const LABEL: Record<Severity, string> = { good: 'Healthy', warning: 'Warning', serious: 'Serious', critical: 'Critical' };

const linkStatus = (ms: number): Severity => (ms > 150 ? 'serious' : ms > 100 ? 'warning' : 'good');

export default function GlobePage() {
  const theme = useTheme();
  const reduced = useMemo(prefersReducedMotion, []);
  const apiRef = useRef<GlobeApi | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  // Northgate's status follows the live feeder telemetry; the rest of the fleet is simulated.
  const feederA = useTelemetry(s => s.frame?.feeders.a ?? 0);
  const northgate: Severity = feederA > FEEDER_LIMIT_MW ? 'critical' : feederA > 100 ? 'warning' : 'good';
  const statuses = useMemo(() => Object.fromEntries(SITES.map(s => [s.id, s.live ? northgate : s.baseStatus])) as Record<string, Severity>, [northgate]);

  const sim = useMemo(() => createFleetSim(), []);
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => {
      sim.step();
      setTick(t => t + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [sim]);

  const colors = useMemo<GlobeColors>(() => {
    const v = cssVar;
    return {
      ocean: v('--globe-ocean'),
      land: v('--globe-land'),
      grid: v('--globe-grid'),
      accent: v('--accent'),
      warning: v('--status-warning'),
      surface: v('--bg-surface'),
      status: { good: v('--status-good'), warning: v('--status-warning'), serious: v('--status-serious'), critical: v('--status-critical') },
    };
  }, [theme]);

  const regions = [...SITES].sort((a, b) => RANK[statuses[a.id]!] - RANK[statuses[b.id]!] || a.name.localeCompare(b.name));
  const siteLatency = (id: string) => {
    const links = ARCS.filter(a => a.from === id || a.to === id).map(a => sim.latency.get(a.id)!);
    return Math.round(links.reduce((s, v) => s + v, 0) / links.length);
  };
  const totalAssets = SITES.reduce((s, x) => s + x.assets, 0);
  const median = (() => {
    const v = ARCS.map(a => sim.latency.get(a.id)!).sort((a, b) => a - b);
    return Math.round(v[Math.floor(v.length / 2)]!);
  })();

  return (
    <div className="grid min-h-[760px] gap-4 xl:h-full xl:grid-cols-[minmax(0,1fr)_420px]">
      <h1 className="sr-only">Globe overview</h1>
      <Panel
        id="globe"
        title="Fleet overview"
        sub={`${SITES.length} regions · WebGL globe`}
        className="min-h-[560px]"
        actions={
          <Button
            onClick={() => {
              setSelected(null);
              apiRef.current?.reset();
            }}
          >
            Reset view
          </Button>
        }
      >
        <div className="absolute inset-0">
          <GlobeScene
            colors={colors}
            statuses={statuses}
            selected={selected}
            onSelect={setSelected}
            reducedMotion={reduced}
            apiRef={apiRef}
            label="3D globe of the fleet's regional grids and the data links between them. The region list beside it has the same information."
          />
        </div>
        <div className="pointer-events-none absolute left-4 top-4 flex flex-wrap gap-2">
          <Chip>{totalAssets.toLocaleString()} assets</Chip>
          <Chip>{ARCS.length} inter-region links</Chip>
          <Chip>Median {median} ms</Chip>
        </div>
        <div className="pointer-events-none absolute bottom-4 left-4 flex flex-col gap-2 rounded-lg border border-line bg-surface/90 p-3">
          <span className="caption">Site status</span>
          {(['good', 'warning', 'critical'] as const).map(s => (
            <span key={s} className="inline-flex items-center gap-2 text-xs text-fg-2">
              <span aria-hidden="true" className={`size-2 rounded-full ${STATUS_DOT[s]}`} />
              {LABEL[s]}
            </span>
          ))}
          <LegendSwatch color="var(--accent)" label="Data link" dashed />
          <LegendSwatch color="var(--status-warning)" label="Degraded link" dashed />
        </div>
        <div className="absolute bottom-4 right-4 flex flex-col gap-1.5">
          <GlobeButton label="Zoom in" onClick={() => apiRef.current?.zoom(0.8)}>
            <IconPlus />
          </GlobeButton>
          <GlobeButton label="Zoom out" onClick={() => apiRef.current?.zoom(1.25)}>
            <IconMinus />
          </GlobeButton>
          <GlobeButton
            label="Reset view"
            onClick={() => {
              setSelected(null);
              apiRef.current?.reset();
            }}
          >
            <IconFit />
          </GlobeButton>
        </div>
      </Panel>

      <div className="grid min-h-0 gap-4 xl:grid-rows-[minmax(0,1fr)_auto]">
        <Panel id="regions" title="Regions" actions={<Chip>{SITES.length}</Chip>} bodyClassName="overflow-auto">
          <ul aria-label="Regional grids, most severe first" className="divide-y divide-line">
            {regions.map(s => {
              const st = statuses[s.id]!;
              const on = selected === s.id;
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => setSelected(on ? null : s.id)}
                    className={`relative flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-raised ${on ? 'bg-accent/10' : ''}`}
                  >
                    {on && <span aria-hidden="true" className="absolute inset-y-0 left-0 w-[3px] bg-accent" />}
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">
                        {s.name}
                        {s.live && <span className="ml-2 text-xs font-normal text-fg-2">live</span>}
                      </span>
                      <span className="block truncate text-xs text-fg-2">
                        {s.grid} · {s.assets.toLocaleString()} assets
                      </span>
                    </span>
                    <span className="mono text-fg-2">{siteLatency(s.id)} ms</span>
                    <StatusBadge status={st} />
                  </button>
                </li>
              );
            })}
          </ul>
        </Panel>

        <Panel id="links" title="Inter-region links" sub="latency, simulated">
          <ul className="space-y-2 px-4 py-3">
            {ARCS.map(a => {
              const ms = Math.round(sim.latency.get(a.id)!);
              return (
                <li key={a.id} className="flex items-center gap-2 text-xs">
                  <span className="min-w-0 flex-1 truncate">
                    {siteById(a.from).name} <span aria-hidden="true">↔</span>
                    <span className="sr-only">to</span> {siteById(a.to).name}
                  </span>
                  <span className="mono w-14 text-right">{ms} ms</span>
                  <span className="w-[92px] text-right">
                    <StatusBadge status={linkStatus(ms)} />
                  </span>
                </li>
              );
            })}
          </ul>
          <div className="border-t border-line px-4 py-3">
            <h3 className="mb-2 text-sm font-semibold">Fleet throughput, last minute</h3>
            <Throughput values={sim.throughput} />
          </div>
        </Panel>
      </div>
    </div>
  );
}

function GlobeButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="grid size-8 place-items-center rounded-md border border-line bg-surface text-fg-2 hover:border-line-strong hover:text-fg"
    >
      {children}
    </button>
  );
}

function Throughput({ values }: { values: number[] }) {
  const w = 388;
  const h = 96;
  const L = 28;
  const x = (i: number) => L + (i / Math.max(1, values.length - 1)) * (w - L - 4);
  const y = (v: number) => 6 + (1 - v / 100) * (h - 22);
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  const last = values.at(-1) ?? 0;
  return (
    <svg width="100%" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Fleet throughput, latest ${last.toFixed(0)} gigabits per second`}>
      {[0, 50, 100].map(t => (
        <g key={t}>
          <line x1={L} x2={w - 4} y1={y(t)} y2={y(t)} stroke={t === 0 ? 'var(--chart-axis)' : 'var(--chart-grid)'} />
          <text x={L - 6} y={y(t) + 4} textAnchor="end" className="mono" fill="var(--text-muted)" fontSize="11">
            {t}
          </text>
        </g>
      ))}
      <path d={d} fill="none" stroke="var(--series-1)" strokeWidth="2" strokeLinejoin="round" />
      <circle cx={x(values.length - 1)} cy={y(last)} r="3.5" fill="var(--series-1)" stroke="var(--bg-surface)" strokeWidth="1.5" />
      <text x={w - 4} y={h - 2} textAnchor="end" fontSize="11" fill="var(--text-secondary)">
        Gbit/s · {last.toFixed(1)} now
      </text>
    </svg>
  );
}
