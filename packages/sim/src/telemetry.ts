import { gaussian, mulberry32 } from './rng';
import type { Severity } from './topology';

export const FEEDER_LIMIT_MW = 120;
/** Length of one simulated incident cycle on Feeder A. */
export const INCIDENT_PERIOD_MS = 300_000;

export interface FeederSample {
  t: number;
  a: number;
  b: number;
  c: number;
}

export interface Kpis {
  assetsOnline: number;
  assetsTotal: number;
  alerts: { critical: number; serious: number; warning: number };
  latencyMs: number;
  latencyP95Ms: number;
  gridLoadMw: number;
  gridCapacityMw: number;
}

export interface TelemetryFrame {
  t: number;
  feeders: FeederSample;
  kpis: Kpis;
  msgRate: number;
}

export interface AlertEvent {
  id: string;
  t: number;
  severity: Severity;
  title: string;
  asset: string;
  region: string;
}

export interface History {
  /** One sample per second, oldest first. */
  samples: FeederSample[];
  alerts: AlertEvent[];
}

const round1 = (v: number) => Math.round(v * 10) / 10;

/** Mean-reverting random walk (Ornstein-Uhlenbeck), stepped per second. */
class Ou {
  constructor(public value: number, private mean: number, private theta: number, private sigma: number) {}
  step(rand: () => number, dtS: number) {
    this.value += this.theta * (this.mean - this.value) * dtS + this.sigma * Math.sqrt(dtS) * gaussian(rand);
    return this.value;
  }
}

/**
 * Time-driven telemetry simulator. Call step(now) with increasing timestamps;
 * it advances in one-second ticks and returns the latest frame plus any alerts raised.
 * Feeder A runs an overload incident once per INCIDENT_PERIOD_MS.
 */
export class Simulator {
  private rand: () => number;
  private time: number;
  private a = new Ou(92, 92, 0.08, 2.2);
  private b = new Ou(66, 66, 0.08, 2.0);
  private c = new Ou(41, 41, 0.1, 1.6);
  private latency = new Ou(38, 38, 0.15, 3);
  private online = 1284;
  private stage = 0; // 0 normal, 1 above 100, 2 above limit
  private counter = 1;
  private active = { critical: 2, serious: 3, warning: 2 };
  private last: TelemetryFrame;

  constructor(private seed = 7, start = Date.now()) {
    this.rand = mulberry32(seed ^ Math.floor(start / INCIDENT_PERIOD_MS));
    this.time = Math.floor(start / 1000) * 1000;
    this.last = this.frame();
  }

  /** Advance to `now`; returns the latest frame and alerts raised since the previous call. */
  step(now: number): { frame: TelemetryFrame; alerts: AlertEvent[] } {
    const alerts: AlertEvent[] = [];
    while (this.time + 1000 <= now) {
      this.time += 1000;
      this.tick(alerts);
    }
    this.last = this.frame();
    return { frame: this.last, alerts };
  }

  /** Builds `minutes` of history ending at `now` (one sample per second) and leaves the simulator at `now`. */
  static withHistory(seed: number, now: number, minutes: number): { sim: Simulator; history: History } {
    const sim = new Simulator(seed, now - minutes * 60_000);
    const samples: FeederSample[] = [];
    const alerts: AlertEvent[] = [];
    while (sim.time + 1000 <= now) {
      sim.time += 1000;
      sim.tick(alerts);
      samples.push(sim.feederSample());
    }
    sim.last = sim.frame();
    return { sim, history: { samples, alerts: alerts.slice(-25) } };
  }

  private spike(t: number) {
    const phase = (t % INCIDENT_PERIOD_MS) / INCIDENT_PERIOD_MS;
    return 46 * Math.exp(-Math.pow((phase - 0.62) / 0.06, 2));
  }

  private feederSample(): FeederSample {
    const s = this.spike(this.time);
    return {
      t: this.time,
      a: round1(Math.max(0, this.a.value + s)),
      b: round1(Math.max(0, this.b.value + s * 0.3)),
      c: round1(Math.max(0, this.c.value)),
    };
  }

  private raise(alerts: AlertEvent[], severity: Severity, title: string, asset: string, region: string) {
    alerts.push({ id: `EVT-${this.seed}-${this.time}-${this.counter++}`, t: this.time, severity, title, asset, region });
    if (severity !== 'good') this.active[severity] += 1;
  }

  private tick(alerts: AlertEvent[]) {
    const r = this.rand;
    this.a.step(r, 1);
    this.b.step(r, 1);
    this.c.step(r, 1);
    this.latency.step(r, 1);
    this.online = Math.max(1270, Math.min(1302, this.online + (r() < 0.1 ? (r() < 0.5 ? -1 : 1) : 0)));

    const a = this.feederSample().a;
    // Only the scheduled incident drives Feeder A alerts; hysteresis stops noise from flapping them.
    const incident = this.spike(this.time) > 6;
    if (this.stage === 0 && incident && a > 100) {
      this.stage = 1;
      this.raise(alerts, 'warning', 'Feeder A load above 100 MW', 'SUB-114', 'East corridor');
    } else if (this.stage === 1 && a > FEEDER_LIMIT_MW) {
      this.stage = 2;
      this.raise(alerts, 'critical', `Feeder A above ${FEEDER_LIMIT_MW} MW limit`, 'SUB-114', 'East corridor');
    } else if (this.stage === 2 && a < 108) {
      this.stage = 3;
      this.raise(alerts, 'serious', 'Automatic load shed, 18 MW', 'SUB-114', 'East corridor');
    } else if (this.stage >= 1 && !incident && a < 98) {
      this.stage = 0;
      this.raise(alerts, 'good', 'Feeder A back under limit', 'SUB-114', 'East corridor');
      this.active.critical = Math.max(0, this.active.critical - 1);
    }

    // Background noise: occasional link and device alerts, and slow recovery.
    const roll = r();
    if (roll < 0.006) this.raise(alerts, 'serious', `Link latency above 250 ms on LNK-${2200 + Math.floor(r() * 60)}`, 'CORE-02', 'East corridor');
    else if (roll < 0.014) this.raise(alerts, 'warning', `Packet loss ${(2 + r() * 3).toFixed(1)}% on EDGE-${5500 + Math.floor(r() * 400)}`, 'SUB-131', 'Harbor district');
    else if (roll < 0.018) {
      const id = `SUB-${100 + Math.floor(r() * 300)}`;
      this.raise(alerts, 'good', `${id} back online`, id, 'North ridge');
    }
    // Open alerts get acknowledged and resolved over time, so the count stays in a realistic band.
    if (r() < 0.02) {
      const k = (['critical', 'serious', 'warning'] as const)[Math.floor(r() * 3)]!;
      this.active[k] = Math.max(k === 'critical' ? 1 : 0, this.active[k] - 1);
    }
    this.active.critical = Math.min(this.active.critical, 4);
    this.active.serious = Math.min(this.active.serious, 9);
    this.active.warning = Math.min(this.active.warning, 14);
  }

  private frame(): TelemetryFrame {
    const f = this.feederSample();
    const load = (f.a + f.b + f.c) * 24.4;
    return {
      t: this.time,
      feeders: f,
      kpis: {
        assetsOnline: this.online,
        assetsTotal: 1302,
        alerts: { ...this.active },
        latencyMs: Math.round(Math.max(12, this.latency.value)),
        latencyP95Ms: Math.round(Math.max(80, this.latency.value * 5.4)),
        gridLoadMw: Math.round(load),
        gridCapacityMw: 6750,
      },
      msgRate: Math.round(1180 + this.rand() * 140),
    };
  }
}
