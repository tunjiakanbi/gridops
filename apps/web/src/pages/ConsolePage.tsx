import { useState } from 'react';
import { useNavigate } from 'react-router';
import type { AlertEvent } from '@gridops/sim';
import { FEEDERS, FeederChart, FeederSummary } from '../charts/FeederChart';
import { useTelemetry } from '../data/telemetry';
import { GraphView, type GraphStats } from '../graph/GraphView';
import { findNode, graphState } from '../graph/model';
import { IconChevron, IconGlobe } from '../ui/icons';
import { Chip, LegendSwatch, Panel, Segmented, Sparkline, StatusBadge } from '../ui/primitives';

export function ConsolePage() {
  const [range, setRange] = useState<'5' | '15' | '60'>('15');
  const [stats, setStats] = useState<GraphStats | null>(null);

  return (
    <div className="grid min-h-[820px] gap-4 xl:h-full xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] xl:grid-rows-[96px_minmax(0,1.4fr)_minmax(0,1fr)]">
      <h1 className="sr-only">Console</h1>
      <Kpis />

      <Panel
        id="topology"
        title="Network topology"
        sub="Live · WebGL2"
        className="min-h-[360px]"
        actions={
          <span className="mono hidden text-fg-2 sm:inline">
            {stats ? `${stats.nodes.toLocaleString()} nodes · ${stats.fps} fps` : 'Starting renderer'}
          </span>
        }
      >
        <GraphView className="absolute inset-0" onStats={setStats} label="Network topology of the simulated grid: core routers, substations and edge devices. Use the asset search to select one." />
        <GraphLegend />
      </Panel>

      <Panel id="map" title="Asset map" sub="Coming next" actions={<Chip dot="bg-accent">East corridor</Chip>} className="min-h-[360px]">
        <div className="grid h-full place-items-center p-6 text-center">
          <div className="max-w-xs">
            <span className="mx-auto mb-3 grid size-10 place-items-center rounded-full bg-raised text-fg-2">
              <IconGlobe />
            </span>
            <p className="font-medium">Geospatial view lands in phase 3</p>
            <p className="mt-1 text-fg-2">MapLibre base map with deck.gl layers for assets, links and clusters, synced with the topology selection.</p>
          </div>
        </div>
      </Panel>

      <Panel
        id="feeders"
        title="Feeder load"
        sub={`MW · last ${range === '60' ? 'hour' : `${range} min`}`}
        className="min-h-[280px]"
        actions={
          <div className="flex items-center gap-4">
            <div className="hidden items-center gap-3.5 md:flex">
              {FEEDERS.map(f => (
                <LegendSwatch key={f.key} color={`var(${f.color})`} label={f.name} />
              ))}
            </div>
            <Segmented
              label="Time range"
              value={range}
              onChange={setRange}
              options={[
                { value: '5', label: '5m' },
                { value: '15', label: '15m' },
                { value: '60', label: '1h' },
              ]}
            />
          </div>
        }
      >
        <FeederChart windowMinutes={Number(range)} className="absolute inset-0" />
        <FeederSummary />
      </Panel>

      <AlertsPanel />
    </div>
  );
}

function Kpis() {
  const k = useTelemetry(s => s.frame?.kpis);
  const sparks = useTelemetry(s => s.sparks);
  const total = k ? k.alerts.critical + k.alerts.serious + k.alerts.warning : 0;
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:col-span-2 xl:grid-cols-4">
      <Kpi label="Assets online" value={k ? k.assetsOnline.toLocaleString() : '—'} sub={k ? `of ${k.assetsTotal.toLocaleString()} · ${k.assetsTotal - k.assetsOnline} offline` : ''}>
        <Sparkline values={sparks.online} label="Assets online, last minute" />
      </Kpi>
      <Kpi label="Active alerts" value={k ? String(total) : '—'} sub={k ? `${k.alerts.critical} critical · ${k.alerts.serious} serious · ${k.alerts.warning} warning` : ''}>
        {k && total > 0 && (
          <div className="flex h-2.5 w-28 gap-0.5" aria-hidden="true">
            <span className="rounded-sm bg-critical" style={{ flex: k.alerts.critical }} />
            <span className="rounded-sm bg-serious" style={{ flex: k.alerts.serious }} />
            <span className="rounded-sm bg-warning" style={{ flex: k.alerts.warning }} />
          </div>
        )}
      </Kpi>
      <Kpi label="Median link latency" value={k ? `${k.latencyMs} ms` : '—'} sub={k ? `p95 ${k.latencyP95Ms} ms` : ''}>
        <Sparkline values={sparks.latency} label="Median latency, last minute" />
      </Kpi>
      <Kpi
        label="Grid load"
        value={k ? `${Math.round((k.gridLoadMw / k.gridCapacityMw) * 100)}%` : '—'}
        sub={k ? `${k.gridLoadMw.toLocaleString()} of ${k.gridCapacityMw.toLocaleString()} MW capacity` : ''}
      >
        <Sparkline values={sparks.load} label="Grid load, last minute" />
      </Kpi>
    </div>
  );
}

function Kpi({ label, value, sub, children }: { label: string; value: string; sub: string; children?: React.ReactNode }) {
  return (
    <section aria-label={label} className="relative flex h-24 items-start justify-between rounded-[10px] border border-line bg-surface px-4 py-3.5">
      <div className="min-w-0">
        <h2 className="caption">{label}</h2>
        <p className="mt-1 text-[28px] font-semibold leading-[34px] tracking-[-0.01em] tabular-nums">{value}</p>
        <p className="truncate text-xs text-fg-2">{sub}</p>
      </div>
      <div className="mt-4 shrink-0">{children}</div>
    </section>
  );
}

function GraphLegend() {
  const items = [
    ['Core router', 'bg-accent'],
    ['Substation', 'bg-s1'],
    ['Edge device', 'bg-fg-3'],
    ['Alerting', 'bg-critical'],
  ] as const;
  return (
    <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap items-center gap-3.5 rounded-md border border-line bg-surface/90 px-2.5 py-1.5">
      {items.map(([label, c]) => (
        <span key={label} className="inline-flex items-center gap-1.5 text-xs text-fg-2">
          <span aria-hidden="true" className={`size-2 rounded-full ${c}`} />
          {label}
        </span>
      ))}
      <LegendSwatch color="var(--accent)" label="Backbone flow" dashed />
    </div>
  );
}

const time = (t: number) => new Date(t).toLocaleTimeString([], { hour12: false });
const LABEL: Record<AlertEvent['severity'], string> = { good: 'Recovered', warning: 'Warning', serious: 'Serious', critical: 'Critical' };

function AlertsPanel() {
  const alerts = useTelemetry(s => s.alerts);
  const navigate = useNavigate();
  return (
    <Panel id="alerts" title="Alerts" actions={<Chip>{alerts.length} recent</Chip>} className="min-h-[280px]" bodyClassName="overflow-auto">
      <ol aria-label="Recent alerts, newest first" className="divide-y divide-line">
        {alerts.slice(0, 30).map(a => (
          <li key={a.id}>
            <button
              type="button"
              onClick={() => {
                const i = findNode(a.asset);
                if (i >= 0) {
                  graphState.set({ selected: i });
                  navigate('/topology');
                }
              }}
              className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-raised"
            >
              <span className="w-24 shrink-0">
                <StatusBadge status={a.severity} label={LABEL[a.severity]} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{a.title}</span>
                <span className="mono block truncate text-fg-3">
                  <time dateTime={new Date(a.t).toISOString()}>{time(a.t)}</time> · {a.asset} · {a.region}
                </span>
              </span>
              <IconChevron className="shrink-0 text-fg-3" />
            </button>
          </li>
        ))}
        {!alerts.length && <li className="px-4 py-6 text-fg-2">Waiting for telemetry…</li>}
      </ol>
    </Panel>
  );
}
