import { describe, expect, it } from 'vitest';
import { authorize, GridOpsClient, GridOpsError, parseHostMessage, rateLimiter, type Theme } from '../src/index';
import { HostMessageSchema, ManifestSchema, PluginMessageSchema } from '../src/host';

const theme: Theme = { mode: 'dark', tokens: { '--bg-canvas': '#0b0f14' } };
const tick = () => new Promise(r => setTimeout(r, 0));

describe('protocol', () => {
  it('accepts a valid manifest and rejects unknown permissions or entries outside /plugins', () => {
    const base = {
      id: 'headroom',
      name: 'Headroom',
      version: '1.0.0',
      description: 'x',
      author: 'GridOps',
      entry: '/plugins/headroom/index.html',
      permissions: ['telemetry:read'],
    };
    expect(ManifestSchema.parse(base).height).toBe(280);
    expect(ManifestSchema.safeParse({ ...base, permissions: ['files:write'] }).success).toBe(false);
    expect(ManifestSchema.safeParse({ ...base, entry: 'https://evil.example/x.html' }).success).toBe(false);
  });

  it('only authorizes methods whose permission was granted', () => {
    expect(authorize('selectAsset', ['telemetry:read', 'selection:read'])).toBe(false);
    expect(authorize('selectAsset', ['selection:write'])).toBe(true);
    expect(authorize('getSelection', ['selection:read'])).toBe(true);
  });

  it('rejects malformed plugin messages', () => {
    expect(PluginMessageSchema.safeParse({ type: 'request', id: 1, method: 'selectAsset', params: { id: 'SUB-114' } }).success).toBe(true);
    expect(PluginMessageSchema.safeParse({ type: 'request', id: 1, method: 'eval', params: {} }).success).toBe(false);
    expect(PluginMessageSchema.safeParse({ type: 'request', id: 1, method: 'selectAsset', params: { id: 'x'.repeat(500) } }).success).toBe(false);
    expect(HostMessageSchema.safeParse({ type: 'theme', data: { mode: 'dark', tokens: { 'color': 'red' } } }).success).toBe(false);
  });

  it('client guards agree with the host schemas on bad input', () => {
    const bad = [
      { type: 'theme', data: { mode: 'dark', tokens: { color: 'red' } } },
      { type: 'alerts', data: [{ id: 'a', t: 1, severity: 'fatal', title: '', asset: '', region: '' }] },
      { type: 'selection', data: { id: 'SUB-1', type: 'router', status: 'good', region: 'x' } },
      { type: 'nope' },
    ];
    for (const m of bad) {
      expect(parseHostMessage(m)).toBeNull();
      expect(HostMessageSchema.safeParse(m).success).toBe(false);
    }
    const good = { type: 'selection', data: { id: 'SUB-114', type: 'sub', status: 'critical', region: 'Lakeside' } };
    expect(parseHostMessage(good)).not.toBeNull();
    expect(HostMessageSchema.safeParse(good).success).toBe(true);
  });

  it('rate limits bursts and refills over time', () => {
    let now = 0;
    const take = rateLimiter(3, 1, () => now);
    expect([take(), take(), take(), take()]).toEqual([true, true, true, false]);
    now = 1000;
    expect(take()).toBe(true);
    expect(take()).toBe(false);
  });
});

describe('client', () => {
  function setup() {
    const ch = new MessageChannel();
    const client = new GridOpsClient(ch.port1, 'test', ['telemetry:read', 'selection:write'], theme, false);
    const sent: unknown[] = [];
    ch.port2.onmessage = e => sent.push(e.data);
    return { client, host: ch.port2, sent, close: () => (ch.port1.close(), ch.port2.close()) };
  }

  it('delivers validated stream messages and replays the latest value to new subscribers', async () => {
    const { client, host, close } = setup();
    const seen: number[] = [];
    client.on('telemetry', t => seen.push(t.feeders.a));
    const data = { t: 1, feeders: { a: 90, b: 80, c: 70 }, limitMw: 120, gridLoadMw: 1, gridCapacityMw: 2, latencyMs: 3 };
    host.postMessage({ type: 'telemetry', data });
    host.postMessage({ type: 'telemetry', data: { ...data, feeders: { a: 'nope' } } }); // dropped
    await tick();
    expect(seen).toEqual([90]);
    let late = 0;
    client.on('telemetry', t => (late = t.feeders.a));
    expect(late).toBe(90);
    close();
  });

  it('resolves and rejects requests by id', async () => {
    const { client, host, sent, close } = setup();
    const ok = client.selectAsset('SUB-114');
    const denied = client.getSelection();
    await tick();
    expect(sent).toEqual([
      { type: 'request', id: 1, method: 'selectAsset', params: { id: 'SUB-114' } },
      { type: 'request', id: 2, method: 'getSelection', params: {} },
    ]);
    host.postMessage({ type: 'response', id: 1, ok: true });
    host.postMessage({ type: 'response', id: 2, ok: false, error: 'Missing permission selection:read' });
    await expect(ok).resolves.toBeUndefined();
    await expect(denied).rejects.toBeInstanceOf(GridOpsError);
    expect(client.can('selection:write')).toBe(true);
    expect(client.can('alerts:read')).toBe(false);
    close();
  });
});
