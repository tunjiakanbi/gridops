import { z } from 'zod';

/**
 * Wire protocol between the telemetry server and the web app.
 * Both sides validate what they receive: nothing off the socket is trusted.
 */

export const MAX_CLIENT_MESSAGE_BYTES = 1024;

const severity = z.enum(['good', 'warning', 'serious', 'critical']);
const finite = z.number().finite();

export const FeederSampleSchema = z.object({ t: finite, a: finite, b: finite, c: finite });

export const TelemetryFrameSchema = z.object({
  t: finite,
  feeders: FeederSampleSchema,
  kpis: z.object({
    assetsOnline: finite,
    assetsTotal: finite,
    alerts: z.object({ critical: finite, serious: finite, warning: finite }),
    latencyMs: finite,
    latencyP95Ms: finite,
    gridLoadMw: finite,
    gridCapacityMw: finite,
  }),
  msgRate: finite,
});

export const AlertEventSchema = z.object({
  id: z.string().max(64),
  t: finite,
  severity,
  title: z.string().max(160),
  asset: z.string().max(32),
  region: z.string().max(48),
});

export const PeerSchema = z.object({
  id: z.string().max(36),
  name: z.string().max(32),
  color: z.number().int().min(0).max(7),
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  view: z.string().max(16),
});

export const ServerMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('hello'), seed: finite, serverTime: finite, you: z.string().max(36) }),
  z.object({
    type: z.literal('history'),
    samples: z.array(FeederSampleSchema).max(7200),
    alerts: z.array(AlertEventSchema).max(100),
  }),
  z.object({ type: z.literal('telemetry'), frame: TelemetryFrameSchema }),
  z.object({ type: z.literal('alerts'), alerts: z.array(AlertEventSchema).max(100) }),
  z.object({ type: z.literal('presence'), peers: z.array(PeerSchema).max(50) }),
]);

export const ClientMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('presence'),
    name: z.string().trim().min(1).max(32),
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    view: z.enum(['console', 'topology', 'replay', 'globe', 'plugins']),
  }),
]);

export type ServerMessage = z.infer<typeof ServerMessageSchema>;
export type ClientMessage = z.infer<typeof ClientMessageSchema>;
export type Peer = z.infer<typeof PeerSchema>;

function parseWith<T>(schema: z.ZodType<T>, raw: string, maxBytes: number): T | null {
  if (raw.length > maxBytes) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  const result = schema.safeParse(data);
  return result.success ? result.data : null;
}

export const parseClientMessage = (raw: string) => parseWith(ClientMessageSchema, raw, MAX_CLIENT_MESSAGE_BYTES);
export const parseServerMessage = (raw: string) => parseWith(ServerMessageSchema, raw, 4_000_000);
