import { describe, expect, it } from 'vitest';
import {
  FEEDER_LIMIT_MW,
  INCIDENT_PERIOD_MS,
  Simulator,
  generateTopology,
  parseClientMessage,
  parseServerMessage,
  topologyStats,
} from '../src';

describe('generateTopology', () => {
  it('is deterministic for a seed', () => {
    const a = generateTopology(7);
    const b = generateTopology(7);
    expect(a.nodes.map(n => n.id)).toEqual(b.nodes.map(n => n.id));
    expect(a.links).toEqual(b.links);
  });

  it('builds about 10k nodes with the incident asset', () => {
    const t = generateTopology(7);
    const s = topologyStats(t);
    expect(s.cores).toBe(24);
    expect(s.subs).toBe(24 * 13);
    expect(s.nodes).toBeGreaterThan(9000);
    expect(t.nodes.find(n => n.id === 'SUB-114')?.status).toBe('critical');
  });

  it('only links valid node indexes', () => {
    const t = generateTopology(3, { cores: 6, subsPerCore: 4, edgesPerSub: 6 });
    for (const l of t.links) {
      expect(t.nodes[l.source]).toBeDefined();
      expect(t.nodes[l.target]).toBeDefined();
    }
  });
});

describe('Simulator', () => {
  it('raises a critical alert when Feeder A crosses the limit during an incident cycle', () => {
    const start = Math.floor(Date.UTC(2026, 11, 10, 17) / INCIDENT_PERIOD_MS) * INCIDENT_PERIOD_MS;
    const sim = new Simulator(7, start);
    const { alerts, frame } = sim.step(start + INCIDENT_PERIOD_MS);
    expect(frame.t).toBe(start + INCIDENT_PERIOD_MS);
    const critical = alerts.find(a => a.severity === 'critical');
    expect(critical?.title).toContain(String(FEEDER_LIMIT_MW));
  });

  it('builds one sample per second of history', () => {
    const now = Date.UTC(2026, 11, 10, 17, 50);
    const { history, sim } = Simulator.withHistory(7, now, 15);
    expect(history.samples).toHaveLength(15 * 60);
    expect(sim.step(now).frame.t).toBe(now);
  });
});

describe('protocol', () => {
  it('accepts a valid presence message', () => {
    expect(parseClientMessage(JSON.stringify({ type: 'presence', name: 'Maya', x: 0.5, y: 0.2, view: 'console' }))).not.toBeNull();
  });

  it('rejects malformed, out-of-range and oversized input', () => {
    expect(parseClientMessage('{nope')).toBeNull();
    expect(parseClientMessage(JSON.stringify({ type: 'presence', name: 'x', x: 4, y: 0, view: 'console' }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ type: 'admin', cmd: 'rm' }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ type: 'presence', name: 'a'.repeat(2000), x: 0, y: 0, view: 'console' }))).toBeNull();
  });

  it('round-trips a telemetry frame', () => {
    const sim = new Simulator(7, 0);
    const { frame } = sim.step(5000);
    expect(parseServerMessage(JSON.stringify({ type: 'telemetry', frame }))).toEqual({ type: 'telemetry', frame });
  });
});

describe('recordIncident', () => {
  it('returns a finished 7.5-minute window with the overload alerts', async () => {
    const { recordIncident, sampleIndexAt, FEEDER_LIMIT_MW } = await import('../src');
    const now = Date.UTC(2026, 11, 10, 18, 7, 13);
    const rec = recordIncident(7, now);
    expect(rec.end).toBeLessThanOrEqual(now);
    expect(rec.samples).toHaveLength(7.5 * 60 + 1);
    expect(rec.samples[0]!.a).toBeLessThan(FEEDER_LIMIT_MW);
    expect(Math.max(...rec.samples.map(s => s.a))).toBeGreaterThan(FEEDER_LIMIT_MW);
    expect(rec.alerts.some(a => a.severity === 'critical')).toBe(true);
    expect(recordIncident(7, now)).toEqual(rec);
    expect(rec.samples[sampleIndexAt(rec.samples, rec.peak)]!.t).toBe(rec.peak);
  });
});
