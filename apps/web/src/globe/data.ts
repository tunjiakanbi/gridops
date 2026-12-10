import { geoEquirectangular, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { mulberry32, type Severity } from '@gridops/sim';
import land110m from 'world-atlas/land-110m.json';

export const GLOBE_RADIUS = 1;

export interface Site {
  id: string;
  name: string;
  grid: string;
  lat: number;
  lon: number;
  assets: number;
  /** Northgate's status comes from live telemetry; the others are simulated. */
  live?: boolean;
  baseStatus: Severity;
  baseLatencyMs: number;
}

// Regional grids in the fleet. Names are invented; locations are approximate.
export const SITES: Site[] = [
  { id: 'umw', name: 'Upper Midwest', grid: 'Northgate Regional Grid', lat: 44.98, lon: -93.27, assets: 1302, live: true, baseStatus: 'good', baseLatencyMs: 24 },
  { id: 'mat', name: 'Mid-Atlantic', grid: 'Tidewater Grid', lat: 38.9, lon: -77.04, assets: 1186, baseStatus: 'good', baseLatencyMs: 31 },
  { id: 'gulf', name: 'Gulf Coast', grid: 'Bayou Interconnect', lat: 29.76, lon: -95.37, assets: 964, baseStatus: 'good', baseLatencyMs: 35 },
  { id: 'pnw', name: 'Pacific Northwest', grid: 'Cascadia Grid', lat: 47.61, lon: -122.33, assets: 881, baseStatus: 'warning', baseLatencyMs: 52 },
  { id: 'nsea', name: 'North Sea', grid: 'Doggerbank Offshore', lat: 55.5, lon: 3.0, assets: 742, baseStatus: 'good', baseLatencyMs: 88 },
  { id: 'iber', name: 'Iberia', grid: 'Meseta Solar', lat: 40.42, lon: -3.7, assets: 658, baseStatus: 'good', baseLatencyMs: 94 },
];

export interface Arc {
  id: string;
  from: string;
  to: string;
  baseLatencyMs: number;
  degraded?: boolean;
}

export const ARCS: Arc[] = [
  { id: 'umw-mat', from: 'umw', to: 'mat', baseLatencyMs: 22 },
  { id: 'umw-gulf', from: 'umw', to: 'gulf', baseLatencyMs: 26 },
  { id: 'umw-pnw', from: 'umw', to: 'pnw', baseLatencyMs: 38 },
  { id: 'mat-gulf', from: 'mat', to: 'gulf', baseLatencyMs: 29 },
  { id: 'mat-nsea', from: 'mat', to: 'nsea', baseLatencyMs: 78 },
  { id: 'mat-iber', from: 'mat', to: 'iber', baseLatencyMs: 84, degraded: true },
  { id: 'nsea-iber', from: 'nsea', to: 'iber', baseLatencyMs: 31 },
];

export const siteById = (id: string) => SITES.find(s => s.id === id)!;

/** Lat/lon in degrees to a point on (or above) the globe, Y up, prime meridian facing +Z. */
export function toVec(lat: number, lon: number, r = GLOBE_RADIUS): [number, number, number] {
  const phi = (lat * Math.PI) / 180;
  const lambda = (lon * Math.PI) / 180;
  return [r * Math.cos(phi) * Math.sin(lambda), r * Math.sin(phi), r * Math.cos(phi) * Math.cos(lambda)];
}

/** Great-circle arc between two sites, lifted off the surface in the middle. */
export function arcPoints(a: Site, b: Site, segments = 64): [number, number, number][] {
  const A = toVec(a.lat, a.lon);
  const B = toVec(b.lat, b.lon);
  const dot = A[0] * B[0] + A[1] * B[1] + A[2] * B[2];
  const omega = Math.acos(Math.max(-1, Math.min(1, dot)));
  const lift = 0.08 + omega * 0.22;
  const pts: [number, number, number][] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const s1 = Math.sin((1 - t) * omega) / Math.sin(omega);
    const s2 = Math.sin(t * omega) / Math.sin(omega);
    const r = GLOBE_RADIUS + Math.sin(Math.PI * t) * lift;
    pts.push([(A[0] * s1 + B[0] * s2) * r, (A[1] * s1 + B[1] * s2) * r, (A[2] * s1 + B[2] * s2) * r]);
  }
  return pts;
}

/**
 * Land as a dot grid: rasterize the Natural Earth 110m land outline into an
 * equirectangular canvas, then keep grid points that land on filled pixels.
 * Rows near the poles get fewer dots so spacing stays even on the sphere.
 */
export function landDots(stepDeg = 1.3): Float32Array {
  const W = 720;
  const H = 360;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const topo = land110m as unknown as Topology<{ land: GeometryCollection }>;
  const land = feature(topo, topo.objects.land);
  const projection = geoEquirectangular().scale(W / (2 * Math.PI)).translate([W / 2, H / 2]);
  ctx.fillStyle = '#000';
  ctx.beginPath();
  geoPath(projection, ctx)(land);
  ctx.fill();
  const pixels = ctx.getImageData(0, 0, W, H).data;
  const out: number[] = [];
  for (let lat = -84; lat <= 84; lat += stepDeg) {
    const ring = Math.max(1, Math.round((360 / stepDeg) * Math.cos((lat * Math.PI) / 180)));
    for (let k = 0; k < ring; k++) {
      const lon = -180 + (k * 360) / ring;
      const x = Math.min(W - 1, Math.floor(((lon + 180) / 360) * W));
      const y = Math.min(H - 1, Math.floor(((90 - lat) / 180) * H));
      if (pixels[(y * W + x) * 4 + 3]! > 128) out.push(...toVec(lat, lon, GLOBE_RADIUS * 1.001));
    }
  }
  return new Float32Array(out);
}

/** Simulated inter-region link latencies and fleet throughput, one step per second. */
export function createFleetSim(seed = 11) {
  const rand = mulberry32(seed);
  const latency = new Map(ARCS.map(a => [a.id, a.baseLatencyMs]));
  const throughput: number[] = [];
  let tp = 62;
  for (let i = 0; i < 60; i++) {
    tp = Math.max(30, Math.min(92, tp + (rand() - 0.5) * 6));
    throughput.push(tp);
  }
  return {
    latency,
    throughput,
    step() {
      for (const a of ARCS) {
        const v = latency.get(a.id)!;
        const target = a.degraded ? a.baseLatencyMs * 2.6 : a.baseLatencyMs;
        latency.set(a.id, Math.max(8, v + (target - v) * 0.2 + (rand() - 0.5) * 6));
      }
      tp = Math.max(30, Math.min(92, tp + (rand() - 0.5) * 6));
      throughput.push(tp);
      if (throughput.length > 60) throughput.shift();
    },
  };
}
