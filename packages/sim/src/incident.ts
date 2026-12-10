import { INCIDENT_PERIOD_MS, Simulator, type AlertEvent, type FeederSample } from './telemetry';

export interface IncidentRecording {
  id: string;
  title: string;
  asset: string;
  region: string;
  start: number;
  end: number;
  /** Time of the Feeder A load peak. */
  peak: number;
  /** One sample per second from start to end. */
  samples: FeederSample[];
  /** Alerts raised inside the window, oldest first. */
  alerts: AlertEvent[];
}

const BEFORE_PEAK_MS = 3.5 * 60_000; // incidents are 5 min apart: stay clear of the previous peak
const AFTER_PEAK_MS = 4 * 60_000;

/**
 * Returns the most recent Feeder A overload incident that has fully finished by `now`,
 * as a recorded window around the peak. Deterministic for a given seed and incident.
 */
export function recordIncident(seed: number, now: number): IncidentRecording {
  let cycle = Math.floor(now / INCIDENT_PERIOD_MS) * INCIDENT_PERIOD_MS;
  let peak = cycle + Math.round(INCIDENT_PERIOD_MS * 0.62);
  if (peak + AFTER_PEAK_MS > now) {
    cycle -= INCIDENT_PERIOD_MS;
    peak -= INCIDENT_PERIOD_MS;
  }
  const start = peak - BEFORE_PEAK_MS;
  const end = peak + AFTER_PEAK_MS;
  // Warm up the simulator well before the window so noise and alert state look natural.
  const { history } = Simulator.withHistory(seed, end, 20);
  const samples = history.samples.filter(s => s.t >= start && s.t <= end);
  const alerts = history.alerts.filter(a => a.t >= start && a.t <= end);
  const number = 2000 + (Math.floor(cycle / INCIDENT_PERIOD_MS) % 1000);
  return {
    id: `INC-${number}`,
    title: 'Feeder overload, East corridor',
    asset: 'SUB-114',
    region: 'East corridor',
    start,
    end,
    peak,
    samples,
    alerts,
  };
}

/** Index of the last sample at or before t (binary search). */
export function sampleIndexAt(samples: FeederSample[], t: number): number {
  let lo = 0;
  let hi = samples.length - 1;
  if (hi < 0 || t < samples[0]!.t) return 0;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (samples[mid]!.t <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}
