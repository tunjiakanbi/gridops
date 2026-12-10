import { z } from 'zod';
import { PERMISSIONS, PROTOCOL_VERSION, type Manifest, type PluginMessage } from './types';

/**
 * zod schemas the host uses to validate manifests and everything a plugin sends.
 * Plugins never trust each other or the host blindly either, but they use the
 * lightweight guards in ./guards so their bundle stays small.
 */
export const ManifestSchema: z.ZodType<Manifest, unknown> = z.object({
  id: z.string().regex(/^[a-z0-9-]{3,40}$/),
  name: z.string().min(1).max(60),
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  description: z.string().max(200),
  author: z.string().max(60),
  /** Path of the plugin page, served from the plugins folder. */
  entry: z.string().regex(/^\/plugins\/[a-z0-9-]+\/[a-z0-9-]+\.html$/),
  permissions: z.array(z.enum(PERMISSIONS)).max(PERMISSIONS.length),
  /** Preferred panel height in px. */
  height: z.number().int().min(120).max(800).default(280),
});

const severity = z.enum(['good', 'warning', 'serious', 'critical']);
const finite = z.number().finite();

export const AssetSchema = z.object({
  id: z.string().max(32),
  type: z.enum(['core', 'sub', 'edge']),
  status: severity,
  region: z.string().max(48),
});

export const TelemetrySchema = z.object({
  t: finite,
  feeders: z.object({ a: finite, b: finite, c: finite }),
  limitMw: finite,
  gridLoadMw: finite,
  gridCapacityMw: finite,
  latencyMs: finite,
});

export const AlertSchema = z.object({
  id: z.string().max(64),
  t: finite,
  severity,
  title: z.string().max(160),
  asset: z.string().max(32),
  region: z.string().max(48),
});

/** Design tokens as CSS custom properties, so plugins can match the host theme. */
export const ThemeSchema = z.object({
  mode: z.enum(['dark', 'light']),
  tokens: z.record(z.string().regex(/^--[a-z0-9-]+$/), z.string().max(40)),
});

export const HostMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('init'),
    protocol: z.literal(PROTOCOL_VERSION),
    pluginId: z.string(),
    granted: z.array(z.enum(PERMISSIONS)),
    theme: ThemeSchema,
  }),
  z.object({ type: z.literal('telemetry'), data: TelemetrySchema }),
  z.object({ type: z.literal('alerts'), data: z.array(AlertSchema).max(50) }),
  z.object({ type: z.literal('selection'), data: AssetSchema.nullable() }),
  z.object({ type: z.literal('theme'), data: ThemeSchema }),
  z.object({ type: z.literal('response'), id: z.number().int(), ok: z.boolean(), result: z.unknown().optional(), error: z.string().max(200).optional() }),
]);

export const PluginRequestSchema = z.discriminatedUnion('method', [
  z.object({ type: z.literal('request'), id: z.number().int().nonnegative(), method: z.literal('selectAsset'), params: z.object({ id: z.string().max(32).nullable() }) }),
  z.object({ type: z.literal('request'), id: z.number().int().nonnegative(), method: z.literal('getSelection'), params: z.object({}).optional() }),
]);
export const PluginMessageSchema = z.union([
  z.object({ type: z.literal('ready'), protocol: z.literal(PROTOCOL_VERSION) }),
  z.object({ type: z.literal('resize'), height: z.number().int().min(80).max(1200) }),
  PluginRequestSchema,
]);

export function parseManifest(v: unknown): Manifest | null {
  const r = ManifestSchema.safeParse(v);
  return r.success ? r.data : null;
}

export function parsePluginMessage(v: unknown): PluginMessage | null {
  const r = PluginMessageSchema.safeParse(v);
  return r.success ? (r.data as PluginMessage) : null;
}
