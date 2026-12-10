import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import type { AlertEvent } from '@gridops/sim';
import { FEEDERS } from '../charts/FeederChart';
import { findNode, graphState } from '../graph/model';
import { ReplayChart } from '../replay/ReplayChart';
import { HOT_THRESHOLD_C, ThermalFeed, hotspotTemp } from '../replay/ThermalFeed';
import { SPEEDS, clock, currentAlertIndex, duration, replay, sampleAt, seek, setSpeed, step, togglePlay, useReplay } from '../replay/state';
import { Button, LegendSwatch, Panel, Segmented, StatusBadge } from '../ui/primitives';

const LABEL: Record<AlertEvent['severity'], string> = { good: 'Recovered', warning: 'Warning', serious: 'Serious', critical: 'Critical' };

export function ReplayPage() {
  const rec = useReplay(s => s.rec);

  // Space toggles playback, arrow keys step, anywhere on the page except inside form fields.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest('input, textarea, select, [contenteditable="true"], button, [role="radio"]')) return;
      if (e.key === ' ') togglePlay();
      else if (e.key === 'ArrowLeft') step(e.shiftKey ? -30 : -5);
      else if (e.key === 'ArrowRight') step(e.shiftKey ? 30 : 5);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="grid min-h-[760px] gap-4 xl:h-full xl:grid-rows-[64px_minmax(0,1fr)_340px]">
      <h1 className="sr-only">Incident replay</h1>
      <IncidentHeader />
      <div className="grid min-h-0 gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <CameraPanel />
        <EventLog />
      </div>
      <Panel
        id="timeline"
        title="Timeline"
        sub={duration(rec.end - rec.start)}
        className="min-h-[340px]"
        actions={
          <div className="flex items-center gap-4">
            <div className="hidden items-center gap-3.5 2xl:flex">
              {FEEDERS.map(f => (
                <LegendSwatch key={f.key} color={`var(${f.color})`} label={f.name} />
              ))}
            </div>
            <Transport />
          </div>
        }
      >
        <div className="flex h-full flex-col">
          <Scrubber />
          <ReplayChart className="min-h-0 flex-1" />
        </div>
      </Panel>
    </div>
  );
}

function IncidentHeader() {
  const rec = useReplay(s => s.rec);
  const [copied, setCopied] = useState(false);

  const share = async () => {
    const offset = Math.round((replay.get().t - rec.start) / 1000);
    const url = `${location.origin}/replay?t=${offset}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Copy this link', url);
    }
  };

  const exportCsv = () => {
    const rows = ['time_iso,feeder_a_mw,feeder_b_mw,feeder_c_mw', ...rec.samples.map(s => `${new Date(s.t).toISOString()},${s.a},${s.b},${s.c}`)];
    rows.push('', 'event_time_iso,severity,asset,region,title');
    for (const a of rec.alerts) rows.push(`${new Date(a.t).toISOString()},${a.severity},${a.asset},${a.region},"${a.title.replace(/"/g, '""')}"`);
    const blob = new Blob([rows.join('\n')], { type: 'text/csv' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${rec.id}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <section aria-label="Incident" className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-line bg-surface px-5 py-3">
      <div className="min-w-0">
        <div className="flex items-center gap-2.5">
          <h2 className="truncate text-xl font-semibold leading-7">
            {rec.id} · {rec.title}
          </h2>
          <StatusBadge status="critical" />
        </div>
        <p className="text-xs text-fg-2">
          {new Date(rec.start).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })} · {clock(rec.start)} to {clock(rec.end)} · {rec.samples.length.toLocaleString()} samples ·{' '}
          {rec.alerts.length} events · simulated recording
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Button onClick={exportCsv}>Export CSV</Button>
        <Button variant="primary" onClick={share} aria-live="polite">
          {copied ? 'Link copied' : 'Copy link to this moment'}
        </Button>
      </div>
    </section>
  );
}

const stamp = (t: number) => {
  const d = new Date(t);
  const p = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${clock(t)}.${p(d.getMilliseconds(), 3)}`;
};

function CameraPanel() {
  const t = useReplay(s => s.t);
  const load = useReplay(s => sampleAt(s));
  const temp = hotspotTemp(load.a);
  const hot = temp >= HOT_THRESHOLD_C;
  const [feed, setFeed] = useState<'thermal' | 'visible'>('thermal');

  return (
    <Panel
      id="camera"
      title="CAM-07 · Substation East yard"
      sub="Synced to playhead"
      className="min-h-[340px]"
      actions={
        <Segmented
          label="Camera feed"
          value={feed}
          onChange={setFeed}
          options={[
            { value: 'thermal', label: 'Thermal' },
            { value: 'visible', label: 'Visible', disabled: true },
          ]}
        />
      }
      bodyClassName="bg-[#070A0D]"
    >
      <figure className="absolute inset-0 m-0 flex items-center justify-center overflow-hidden">
        <ThermalFeed className="h-full max-w-full" />
        <figcaption className="sr-only">
          Simulated thermal camera at {clock(t)}. Transformer TX-114A at {temp} degrees Celsius{hot ? ', above the 80 degree alarm' : ''}.
        </figcaption>
        <span className="mono absolute left-4 top-4 flex items-center gap-2 rounded bg-black/60 px-2 py-1 text-white">
          <span aria-hidden="true" className="size-2 rounded-full bg-[#DC3C3D]" />
          {stamp(t)}
        </span>
        <span className="absolute right-4 top-4 text-xs text-[#C9D3DD]">Simulated footage</span>
        {hot && (
          <span className="mono absolute left-1/2 top-[18%] -translate-x-[45%] rounded bg-black/70 px-2 py-0.5 font-medium text-white">
            Hotspot {temp} °C · TX-114A
          </span>
        )}
        <span className="mono absolute bottom-4 left-4 rounded bg-black/60 px-2 py-1 text-white">
          TX-114A {temp} °C · Feeder A {load.a.toFixed(1)} MW
        </span>
      </figure>
    </Panel>
  );
}

function EventLog() {
  const alerts = useReplay(s => s.rec.alerts);
  const current = useReplay(currentAlertIndex);
  const listRef = useRef<HTMLOListElement>(null);
  const navigate = useNavigate();

  // Keep the current event visible inside the list without scrolling the page.
  useEffect(() => {
    const list = listRef.current;
    const row = list?.children[current] as HTMLElement | undefined;
    if (!list || !row) return;
    const parent = list.parentElement!;
    if (row.offsetTop < parent.scrollTop || row.offsetTop + row.offsetHeight > parent.scrollTop + parent.clientHeight) {
      parent.scrollTop = row.offsetTop - parent.clientHeight / 2;
    }
  }, [current]);

  return (
    <Panel
      id="events"
      title="Event log"
      sub={`${alerts.length} events`}
      className="min-h-[340px]"
      bodyClassName="overflow-auto"
      actions={
        <Button
          variant="ghost"
          onClick={() => {
            graphState.set({ selected: findNode('SUB-114') });
            navigate('/topology');
          }}
        >
          Show SUB-114
        </Button>
      }
    >
      <ol ref={listRef} aria-label="Incident events, oldest first" className="relative divide-y divide-line">
        {alerts.map((a, i) => {
          const isCurrent = i === current;
          const future = i > current;
          return (
            <li key={a.id}>
              <button
                type="button"
                aria-current={isCurrent ? 'step' : undefined}
                onClick={() => seek(a.t)}
                className={`relative flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-raised ${isCurrent ? 'bg-accent/10' : ''}`}
              >
                {isCurrent && <span aria-hidden="true" className="absolute inset-y-0 left-0 w-[3px] bg-accent" />}
                <time className={`mono shrink-0 ${isCurrent ? 'text-fg' : 'text-fg-3'}`} dateTime={new Date(a.t).toISOString()}>
                  {clock(a.t)}
                </time>
                <span className="w-24 shrink-0">
                  <StatusBadge status={a.severity} label={LABEL[a.severity]} />
                </span>
                <span className={`min-w-0 flex-1 truncate ${isCurrent ? 'font-medium' : ''} ${future ? 'text-fg-2' : ''}`}>{a.title}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}

function Transport() {
  const playing = useReplay(s => s.playing);
  const speed = useReplay(s => s.speed);
  const t = useReplay(s => s.t);
  const end = useReplay(s => s.rec.end);
  return (
    <div className="flex items-center gap-2">
      <IconButton label="Back 5 seconds" onClick={() => step(-5)}>
        <path d="M5 5h2v10H5zM16 5l-8 5 8 5z" />
      </IconButton>
      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing ? 'Pause' : 'Play'}
        className="grid size-9 place-items-center rounded-full bg-accent text-on-accent hover:brightness-110"
      >
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" fill="currentColor">
          {playing ? <path d="M5 4h3.5v12H5zM11.5 4H15v12h-3.5z" /> : <path d="M6 4l10 6-10 6z" />}
        </svg>
      </button>
      <IconButton label="Forward 5 seconds" onClick={() => step(5)}>
        <path d="M13 5h2v10h-2zM4 5l8 5-8 5z" />
      </IconButton>
      <span className="mono font-medium tabular-nums">
        {clock(t)} / {clock(end)}
      </span>
      <Segmented label="Playback speed" value={String(speed)} onChange={v => setSpeed(Number(v) as (typeof SPEEDS)[number])} options={SPEEDS.map(s => ({ value: String(s), label: `${s}×` }))} />
    </div>
  );
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="grid size-8 place-items-center rounded-md border border-line bg-surface text-fg-2 hover:text-fg">
      <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" fill="currentColor">
        {children}
      </svg>
    </button>
  );
}

/** Keyboard- and screen-reader-friendly playhead control above the chart. */
function Scrubber() {
  const rec = useReplay(s => s.rec);
  const t = useReplay(s => s.t);
  const load = useReplay(sampleAt);
  return (
    <div className="flex items-center gap-3 px-4 pt-3">
      <label htmlFor="playhead" className="caption shrink-0">
        Playhead
      </label>
      <input
        id="playhead"
        type="range"
        min={0}
        max={(rec.end - rec.start) / 1000}
        step={1}
        value={Math.round((t - rec.start) / 1000)}
        onChange={e => seek(rec.start + Number(e.target.value) * 1000)}
        aria-valuetext={`${clock(t)}, Feeder A ${load.a.toFixed(0)} megawatts`}
        className="min-w-0 flex-1 accent-[var(--accent)]"
      />
      <span className="mono hidden shrink-0 gap-3 text-fg-2 md:flex">
        {FEEDERS.map(f => (
          <span key={f.key}>
            {f.name.replace('Feeder ', '')} <span className="text-fg">{load[f.key].toFixed(1)}</span>
          </span>
        ))}
        <span>MW</span>
      </span>
    </div>
  );
}
