/** Shared constants and types for the GridOps plugin protocol. No runtime dependencies. */

export const PROTOCOL_VERSION = 1;

export const PERMISSIONS = ['telemetry:read', 'alerts:read', 'selection:read', 'selection:write'] as const;
export type Permission = (typeof PERMISSIONS)[number];

export const PERMISSION_LABEL: Record<Permission, string> = {
  'telemetry:read': 'Read live telemetry',
  'alerts:read': 'Read alerts',
  'selection:read': 'See the selected asset',
  'selection:write': 'Change the selected asset',
};

export type Severity = 'good' | 'warning' | 'serious' | 'critical';

export interface Manifest {
  id: string;
  name: string;
  version: string;
  description: string;
  author: string;
  /** Path of the plugin page, served from the plugins folder. */
  entry: string;
  permissions: Permission[];
  /** Preferred panel height in px. */
  height: number;
}

export interface Asset {
  id: string;
  type: 'core' | 'sub' | 'edge';
  status: Severity;
  region: string;
}

export interface Telemetry {
  t: number;
  feeders: { a: number; b: number; c: number };
  limitMw: number;
  gridLoadMw: number;
  gridCapacityMw: number;
  latencyMs: number;
}

export interface Alert {
  id: string;
  t: number;
  severity: Severity;
  title: string;
  asset: string;
  region: string;
}

/** Design tokens as CSS custom properties, so plugins can match the host theme. */
export interface Theme {
  mode: 'dark' | 'light';
  tokens: Record<string, string>;
}

export type HostMessage =
  | { type: 'init'; protocol: typeof PROTOCOL_VERSION; pluginId: string; granted: Permission[]; theme: Theme }
  | { type: 'telemetry'; data: Telemetry }
  | { type: 'alerts'; data: Alert[] }
  | { type: 'selection'; data: Asset | null }
  | { type: 'theme'; data: Theme }
  | { type: 'response'; id: number; ok: boolean; result?: unknown; error?: string };

export type PluginRequest =
  | { type: 'request'; id: number; method: 'selectAsset'; params: { id: string | null } }
  | { type: 'request'; id: number; method: 'getSelection'; params?: Record<string, never> };
export type PluginMessage =
  | { type: 'ready'; protocol: typeof PROTOCOL_VERSION }
  | { type: 'resize'; height: number }
  | PluginRequest;
export type Method = PluginRequest['method'];

/** Which permission each request method needs. */
export const METHOD_PERMISSION: Record<Method, Permission> = {
  selectAsset: 'selection:write',
  getSelection: 'selection:read',
};

/** Which permission each host push needs. */
export const STREAM_PERMISSION = {
  telemetry: 'telemetry:read',
  alerts: 'alerts:read',
  selection: 'selection:read',
} as const satisfies Record<string, Permission>;

export function authorize(method: Method, granted: readonly Permission[]): boolean {
  return granted.includes(METHOD_PERMISSION[method]);
}

/** Simple token bucket: `capacity` calls, refilled at `perSecond`. */
export function rateLimiter(capacity: number, perSecond: number, now: () => number = () => Date.now()) {
  let tokens = capacity;
  let last = now();
  return () => {
    const t = now();
    tokens = Math.min(capacity, tokens + ((t - last) / 1000) * perSecond);
    last = t;
    if (tokens < 1) return false;
    tokens -= 1;
    return true;
  };
}
