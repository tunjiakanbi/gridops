import { useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { displayName, sendPresence, useTelemetry } from '../data/telemetry';
import { findNode, graphState } from '../graph/model';
import { setTheme, useTheme } from '../lib/theme';
import { IconConsole, IconGlobe, IconPlugins, IconReplay, IconSearch, IconSettings, IconTopology } from '../ui/icons';
import { Chip, Segmented } from '../ui/primitives';

const NAV = [
  { to: '/', label: 'Console', icon: IconConsole, view: 'console' },
  { to: '/topology', label: 'Topology', icon: IconTopology, view: 'topology' },
  { to: '/replay', label: 'Incident replay', icon: IconReplay, view: 'replay' },
  { to: '/globe', label: 'Globe', icon: IconGlobe, view: 'globe' },
  { to: '/plugins', label: 'Plugins', icon: IconPlugins, view: 'plugins' },
] as const;

const PEER_COLORS = ['--series-1', '--series-2', '--series-3', '--accent', '--status-warning', '--series-1', '--series-2', '--series-3'];

export function Shell() {
  const theme = useTheme();
  const location = useLocation();
  const view = NAV.find(n => n.to === location.pathname)?.view ?? 'console';
  const mainRef = useRef<HTMLElement>(null);
  const peers = useTelemetry(s => s.peers);

  return (
    <div className="grid h-dvh grid-cols-[64px_1fr] grid-rows-[56px_1fr]">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>
      <TopBar theme={theme} />
      <nav aria-label="Primary" className="row-start-2 flex flex-col items-center gap-2 border-r border-line bg-surface py-3">
        {NAV.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end
            aria-label={label}
            title={label}
            className={({ isActive }) =>
              `grid size-10 place-items-center rounded-lg ${isActive ? 'bg-accent/15 text-accent' : 'text-fg-2 hover:bg-raised hover:text-fg'}`
            }
          >
            <Icon />
          </NavLink>
        ))}
        <span className="flex-1" />
        <button type="button" aria-label="Settings (not available in this demo)" title="Settings" disabled className="grid size-10 place-items-center rounded-lg text-fg-3">
          <IconSettings />
        </button>
      </nav>
      <main
        id="main"
        ref={mainRef}
        className="relative row-start-2 col-start-2 min-h-0 overflow-auto p-4"
        onPointerMove={e => {
          const rect = mainRef.current!.getBoundingClientRect();
          sendPresence((e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height, view);
        }}
      >
        <Outlet />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          {peers
            .filter(p => p.view === view)
            .map(p => (
              <div key={p.id} className="absolute transition-[left,top] duration-100 ease-linear" style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}>
                <svg width="14" height="21" viewBox="0 0 14 21">
                  <path d="M0 0v17l4.5-4 3.5 7 2.5-1-3.3-7H13Z" fill={`var(${PEER_COLORS[p.color]})`} stroke="var(--bg-surface)" strokeWidth="1.25" />
                </svg>
                <span className="ml-3 -mt-1 inline-block rounded border-[1.5px] bg-surface px-1.5 text-xs text-fg" style={{ borderColor: `var(${PEER_COLORS[p.color]})` }}>
                  {p.name}
                </span>
              </div>
            ))}
        </div>
      </main>
    </div>
  );
}

function TopBar({ theme }: { theme: 'dark' | 'light' }) {
  const connection = useTelemetry(s => s.connection);
  const msgRate = useTelemetry(s => s.frame?.msgRate ?? 0);
  const peers = useTelemetry(s => s.peers);
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [notFound, setNotFound] = useState(false);

  const status =
    connection === 'live'
      ? { dot: 'bg-good', text: 'Live', detail: `${msgRate.toLocaleString()} msg/s` }
      : connection === 'local'
        ? { dot: 'bg-warning', text: 'Local sim', detail: 'waiting for server' }
        : { dot: 'bg-fg-3', text: 'Connecting', detail: '' };

  return (
    <header className="col-span-2 flex items-center justify-between gap-4 border-b border-line bg-surface px-4">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="grid size-7 place-items-center rounded-[7px] bg-accent">
          <svg width="28" height="28" viewBox="0 0 28 28">
            <path d="M8 9 20 11 13 20Z" fill="none" stroke="var(--text-on-accent)" strokeWidth="1.5" strokeLinejoin="round" />
            <circle cx="8" cy="9" r="2.5" fill="var(--text-on-accent)" />
            <circle cx="20" cy="11" r="2.5" fill="var(--text-on-accent)" />
            <circle cx="13" cy="20" r="2.5" fill="var(--text-on-accent)" />
          </svg>
        </span>
        <span className="text-sm font-semibold">GridOps</span>
        <span aria-hidden="true" className="h-5 w-px bg-line" />
        <span className="hidden font-medium text-fg-2 md:inline">Northgate Regional Grid</span>
        <Chip>Simulated data</Chip>
      </div>

      <div className="flex items-center gap-4">
        <form
          role="search"
          className="hidden lg:block"
          onSubmit={e => {
            e.preventDefault();
            const i = findNode(query);
            setNotFound(i < 0);
            if (i >= 0) {
              graphState.set({ selected: i });
              navigate('/topology');
            }
          }}
        >
          <label className="flex h-8 w-72 items-center gap-2 rounded-md border border-line bg-raised px-2.5 text-fg-3 focus-within:border-accent">
            <IconSearch />
            <span className="sr-only">Find an asset by id</span>
            <input
              value={query}
              onChange={e => {
                setQuery(e.target.value);
                setNotFound(false);
              }}
              placeholder="Find asset, e.g. SUB-114"
              aria-invalid={notFound}
              aria-describedby={notFound ? 'search-error' : undefined}
              className="min-w-0 flex-1 bg-transparent text-xs text-fg placeholder:text-fg-3 focus:outline-none"
            />
            <kbd className="rounded border border-line-strong px-1 text-xs">⏎</kbd>
          </label>
          {notFound && (
            <span id="search-error" role="alert" className="sr-only">
              No asset with that id.
            </span>
          )}
        </form>

        <div className="flex items-center gap-1.5" role="status" aria-live="polite">
          <span aria-hidden="true" className={`size-2 rounded-full ${status.dot}`} />
          <span className="caption !text-fg">{status.text}</span>
          {status.detail && <span className="mono text-fg-2">{status.detail}</span>}
        </div>

        <ul aria-label="People here" className="flex items-center -space-x-1.5">
          {[{ id: 'me', name: displayName(), color: -1 }, ...peers.slice(0, 4)].map(p => (
            <li
              key={p.id}
              title={p.id === 'me' ? `${p.name} (you)` : p.name}
              className="grid size-7 place-items-center rounded-full border-2 bg-raised text-[10px] font-semibold uppercase"
              style={{ borderColor: p.color < 0 ? 'var(--accent)' : `var(${PEER_COLORS[p.color]})` }}
            >
              <span aria-hidden="true">{initials(p.name)}</span>
              <span className="sr-only">{p.id === 'me' ? `${p.name} (you)` : p.name}</span>
            </li>
          ))}
        </ul>

        <Segmented
          label="Theme"
          value={theme}
          onChange={setTheme}
          options={[
            { value: 'dark', label: 'Dark' },
            { value: 'light', label: 'Light' },
          ]}
        />
      </div>
    </header>
  );
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map(w => w[0] ?? '')
    .join('')
    .slice(0, 2);
