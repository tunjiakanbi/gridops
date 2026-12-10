import { PERMISSION_LABEL, type Permission } from '@gridops/sdk';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { getGraph, graphState } from '../graph/model';
import { useStore } from '../lib/store';
import { activity, connectPlugin, type ActivityKind } from '../plugins/host';
import { loadPlugins, updatePlugin, usePlugins, type InstalledPlugin } from '../plugins/registry';
import { Button, Chip, Panel, StatusBadge } from '../ui/primitives';

export function PluginsPage() {
  const { status, items, rejected } = usePlugins();
  useEffect(() => {
    void loadPlugins();
  }, []);
  const enabled = items.filter(p => p.enabled);

  return (
    <div className="grid gap-4 xl:grid-cols-[320px_minmax(0,1fr)]">
      <div className="flex flex-col gap-4">
        <header>
          <h1 className="text-lg font-semibold leading-6">Plugins</h1>
          <p className="mt-1 text-fg-2">
            Third-party panels built with the GridOps SDK. Each one runs in a sandboxed frame and only sees the data you grant it.
          </p>
        </header>
        <Panel title="Installed" sub={status === 'ready' ? `${items.length} plugins` : undefined} id="installed">
          {status === 'loading' && <p className="p-4 text-fg-2">Loading plugins…</p>}
          <ul className="divide-y divide-line">
            {items.map(p => (
              <PluginSettings key={p.manifest.id} plugin={p} />
            ))}
          </ul>
          {rejected.length > 0 && (
            <p className="border-t border-line p-4 text-xs text-critical">Rejected {rejected.length} invalid manifest(s): {rejected.join(', ')}</p>
          )}
        </Panel>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <SelectionBar />
        {status === 'ready' && enabled.length === 0 && (
          <p className="rounded-[10px] border border-dashed border-line p-6 text-fg-2">No plugins are turned on. Turn one on under Installed.</p>
        )}
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {enabled.map(p => (
            // Remount when permissions change so the plugin reconnects with the new grant.
            <PluginPanel key={`${p.manifest.id}:${p.granted.join(',')}`} plugin={p} />
          ))}
        </div>
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <ActivityLog />
          <BuildAPlugin />
        </div>
      </div>
    </div>
  );
}

function PluginSettings({ plugin }: { plugin: InstalledPlugin }) {
  const { manifest: m, enabled, granted } = plugin;
  const toggle = (p: Permission, on: boolean) =>
    updatePlugin(m.id, { granted: on ? m.permissions.filter(x => x === p || granted.includes(x)) : granted.filter(x => x !== p) });

  return (
    <li className="p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{m.name}</p>
          <p className="mono text-fg-3">
            v{m.version} · {m.author}
          </p>
          <p className="mt-1 text-fg-2">{m.description}</p>
        </div>
        <label className="flex shrink-0 cursor-pointer items-center gap-2 text-xs text-fg-2">
          <input
            type="checkbox"
            role="switch"
            checked={enabled}
            onChange={e => updatePlugin(m.id, { enabled: e.target.checked })}
            className="peer sr-only"
          />
          <span
            aria-hidden="true"
            className="relative h-5 w-9 rounded-full border border-line-strong bg-raised transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-3.5 after:rounded-full after:bg-fg-2 after:transition-transform peer-checked:border-accent peer-checked:bg-accent peer-checked:after:translate-x-4 peer-checked:after:bg-on-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent"
          />
          <span className="sr-only">Turn on {m.name}</span>
          <span aria-hidden="true">{enabled ? 'On' : 'Off'}</span>
        </label>
      </div>
      <fieldset className="mt-3" disabled={!enabled}>
        <legend className="caption mb-1.5">Permissions</legend>
        <ul className="flex flex-col gap-1.5">
          {m.permissions.map(p => (
            <li key={p}>
              <label className="flex cursor-pointer items-center gap-2">
                <input type="checkbox" checked={granted.includes(p)} onChange={e => toggle(p, e.target.checked)} className="size-4 accent-[var(--accent)]" />
                <span>{PERMISSION_LABEL[p]}</span>
                <code className="mono text-fg-3">{p}</code>
              </label>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-fg-3">Changing permissions reconnects the plugin.</p>
      </fieldset>
    </li>
  );
}

function PluginPanel({ plugin }: { plugin: InstalledPlugin }) {
  const { manifest: m, granted } = plugin;
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(m.height);
  const [nonce, setNonce] = useState(0);
  const cleanup = useRef<(() => void) | null>(null);

  // Disconnect when the panel goes away.
  useEffect(() => () => cleanup.current?.(), []);

  const onLoad = () => {
    cleanup.current?.();
    if (frame.current) cleanup.current = connectPlugin(frame.current, m, granted, h => setHeight(Math.min(800, Math.max(80, h))));
  };

  return (
    <Panel
      title={m.name}
      sub={<span className="mono">sandboxed · v{m.version}</span>}
      id={`plugin-${m.id}`}
      actions={
        <Button variant="ghost" className="!h-7 !px-2 text-xs" onClick={() => setNonce(n => n + 1)} aria-label={`Reload ${m.name}`}>
          Reload
        </Button>
      }
    >
      <iframe
        key={nonce}
        ref={frame}
        src={m.entry}
        title={`${m.name} plugin`}
        // Scripts only: no same-origin access, no forms, popups, navigation of the top page or storage.
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
        allow=""
        onLoad={onLoad}
        style={{ height }}
        className="block w-full border-0"
      />
    </Panel>
  );
}

function SelectionBar() {
  const navigate = useNavigate();
  const selected = useStore(graphState, s => s.selected);
  const node = selected >= 0 ? getGraph().nodes[selected] : undefined;
  return (
    <div className="flex min-h-12 flex-wrap items-center gap-3 rounded-[10px] border border-line bg-surface px-4 py-2" role="status" aria-live="polite">
      <span className="caption">Selected asset</span>
      {node ? (
        <>
          <span className="mono text-fg">{node.id}</span>
          <StatusBadge status={node.status} />
          <span className="text-fg-2">{node.region}</span>
          <span className="flex-1" />
          <Button onClick={() => navigate('/topology')}>Open in topology</Button>
          <Button variant="ghost" onClick={() => graphState.set({ selected: -1 })}>
            Clear
          </Button>
        </>
      ) : (
        <span className="text-fg-2">None. Plugins with “Change the selected asset” can set it.</span>
      )}
    </div>
  );
}

const KIND: Record<ActivityKind, { label: string; dot: string }> = {
  connect: { label: 'Connected', dot: 'bg-good' },
  request: { label: 'Request', dot: 'bg-accent' },
  denied: { label: 'Denied', dot: 'bg-critical' },
  error: { label: 'Error', dot: 'bg-serious' },
  disconnect: { label: 'Disconnected', dot: 'bg-fg-3' },
};

function ActivityLog() {
  const items = useStore(activity, s => s.items);
  return (
    <Panel title="Activity" sub="What plugins asked for, including refusals" id="activity" bodyClassName="max-h-[320px] overflow-auto">
      {items.length === 0 ? (
        <p className="p-4 text-fg-2">Nothing yet.</p>
      ) : (
        <table className="w-full text-left">
          <thead className="sticky top-0 bg-surface">
            <tr className="caption">
              <th scope="col" className="px-4 py-2 font-semibold">
                Time
              </th>
              <th scope="col" className="px-2 py-2 font-semibold">
                Plugin
              </th>
              <th scope="col" className="px-2 py-2 font-semibold">
                Event
              </th>
              <th scope="col" className="px-4 py-2 font-semibold">
                Detail
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map(a => (
              <tr key={a.id} className="border-t border-line align-top">
                <td className="mono whitespace-nowrap px-4 py-2 text-fg-2">{new Date(a.t).toLocaleTimeString()}</td>
                <td className="whitespace-nowrap px-2 py-2">{a.plugin}</td>
                <td className="px-2 py-2">
                  <Chip dot={KIND[a.kind].dot}>{KIND[a.kind].label}</Chip>
                </td>
                <td className="mono px-4 py-2 text-fg-2">{a.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  );
}

const SNIPPET = `<!-- /plugins/my-plugin/index.html -->
<script src="/plugins/sdk/gridops-sdk.js"></script>
<script src="main.js"></script>

// main.js
const gridops = await GridOpsSDK.connect();

gridops.on('telemetry', t => {
  render(t.feeders.a, t.limitMw);
});

// Needs "selection:write" in the manifest
await gridops.selectAsset('SUB-114');`;

function BuildAPlugin() {
  return (
    <Panel title="Build a plugin" id="build">
      <div className="flex flex-col gap-3 p-4">
        <p className="text-fg-2">
          Add a manifest that lists the permissions you need, then connect with the SDK. Requests without a granted permission are refused
          and logged. Theme tokens arrive as CSS variables.
        </p>
        <pre className="mono overflow-auto rounded-md border border-line bg-raised p-3 text-fg">
          <code>{SNIPPET}</code>
        </pre>
        <a className="text-accent underline underline-offset-2" href="https://github.com/tunjiakanbi/gridops/tree/main/packages/sdk" target="_blank" rel="noreferrer">
          SDK reference on GitHub
        </a>
      </div>
    </Panel>
  );
}
