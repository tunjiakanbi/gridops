import { parseManifest, type Manifest, type Permission } from '@gridops/sdk/host';
import { createStore, useStore } from '../lib/store';

/** Manifests of the plugins this deployment ships. A real host would load these from a registry service. */
const SOURCES = ['/plugins/feeder-headroom/manifest.json', '/plugins/alert-triage/manifest.json'];

export interface InstalledPlugin {
  manifest: Manifest;
  enabled: boolean;
  /** Permissions the operator has granted: a subset of what the manifest asks for. */
  granted: Permission[];
}

export const plugins = createStore<{ status: 'loading' | 'ready' | 'error'; items: InstalledPlugin[]; rejected: string[] }>({
  status: 'loading',
  items: [],
  rejected: [],
});
export const usePlugins = () => useStore(plugins, s => s);

let loading: Promise<void> | null = null;
export function loadPlugins() {
  loading ??= Promise.all(
    SOURCES.map(async url => {
      try {
        const res = await fetch(url, { headers: { accept: 'application/json' } });
        return { url, manifest: res.ok ? parseManifest(await res.json()) : null };
      } catch {
        return { url, manifest: null };
      }
    }),
  ).then(results => {
    plugins.set({
      status: 'ready',
      items: results.flatMap(r => (r.manifest ? [{ manifest: r.manifest, enabled: true, granted: [...r.manifest.permissions] }] : [])),
      rejected: results.filter(r => !r.manifest).map(r => r.url),
    });
  });
  return loading;
}

export function updatePlugin(id: string, change: Partial<Pick<InstalledPlugin, 'enabled' | 'granted'>>) {
  plugins.set(s => ({ items: s.items.map(p => (p.manifest.id === id ? { ...p, ...change } : p)) }));
}
