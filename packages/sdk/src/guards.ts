import { PERMISSIONS, PROTOCOL_VERSION, type HostMessage, type Permission } from './types';

/**
 * Lightweight checks for messages arriving in a plugin. The plugin bundle stays small
 * (no schema library); the host does full zod validation on everything a plugin sends.
 */
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const str = (v: unknown, max = 200): v is string => typeof v === 'string' && v.length <= max;
const SEVERITIES = new Set(['good', 'warning', 'serious', 'critical']);
const TYPES = new Set(['core', 'sub', 'edge']);

function isTheme(v: unknown) {
  return (
    isObj(v) &&
    (v.mode === 'dark' || v.mode === 'light') &&
    isObj(v.tokens) &&
    Object.entries(v.tokens).every(([k, val]) => /^--[a-z0-9-]+$/.test(k) && str(val, 40))
  );
}
function isAsset(v: unknown) {
  return isObj(v) && str(v.id, 32) && TYPES.has(v.type as string) && SEVERITIES.has(v.status as string) && str(v.region, 48);
}
function isAlert(v: unknown) {
  return isObj(v) && str(v.id, 64) && num(v.t) && SEVERITIES.has(v.severity as string) && str(v.title, 160) && str(v.asset, 32) && str(v.region, 48);
}
function isTelemetry(v: unknown) {
  return (
    isObj(v) && num(v.t) && isObj(v.feeders) && num(v.feeders.a) && num(v.feeders.b) && num(v.feeders.c) &&
    num(v.limitMw) && num(v.gridLoadMw) && num(v.gridCapacityMw) && num(v.latencyMs)
  );
}

export function parseHostMessage(v: unknown): HostMessage | null {
  if (!isObj(v)) return null;
  switch (v.type) {
    case 'init':
      return v.protocol === PROTOCOL_VERSION && str(v.pluginId, 40) && Array.isArray(v.granted) &&
        v.granted.every(p => (PERMISSIONS as readonly string[]).includes(p as string)) && isTheme(v.theme)
        ? (v as unknown as HostMessage) : null;
    case 'telemetry':
      return isTelemetry(v.data) ? (v as unknown as HostMessage) : null;
    case 'alerts':
      return Array.isArray(v.data) && v.data.length <= 50 && v.data.every(isAlert) ? (v as unknown as HostMessage) : null;
    case 'selection':
      return v.data === null || isAsset(v.data) ? (v as unknown as HostMessage) : null;
    case 'theme':
      return isTheme(v.data) ? (v as unknown as HostMessage) : null;
    case 'response':
      return Number.isInteger(v.id) && typeof v.ok === 'boolean' && (v.error === undefined || str(v.error)) ? (v as unknown as HostMessage) : null;
    default:
      return null;
  }
}

export type { Permission };
