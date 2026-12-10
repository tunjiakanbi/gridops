import { useEffect, useRef } from 'react';
import { replay, sampleAt } from './state';

/** Hotspot temperature derived from Feeder A load, so the "camera" follows the telemetry. */
export const hotspotTemp = (loadMw: number) => Math.round(Math.max(38, Math.min(104, 38 + (loadMw - 80) * 1.15)));
export const HOT_THRESHOLD_C = 80;

const W = 820;
const H = 396;

/**
 * Simulated thermal camera, drawn on a 2D canvas and synced to the replay playhead.
 * The static scene is drawn once; each frame only paints the hotspot and detection box.
 */
export function ThermalFeed({ className = '' }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(dpr, dpr);
    const scene = drawScene(dpr);

    let lastT = -1;
    const paint = () => {
      const s = replay.get();
      if (s.t === lastT) return;
      lastT = s.t;
      const load = sampleAt(s).a;
      const temp = hotspotTemp(load);
      ctx.drawImage(scene, 0, 0, W, H);
      // Thermal bloom on the middle transformer; size and heat follow the load.
      const k = Math.max(0, Math.min(1, (temp - 38) / (104 - 38)));
      const cx = 375;
      const cy = 182;
      const r = 40 + k * 70;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, `rgba(255, ${Math.round(200 + 40 * k)}, ${Math.round(90 + 60 * k)}, ${0.35 + 0.6 * k})`);
      g.addColorStop(0.35, `rgba(245, 115, 40, ${0.25 + 0.55 * k})`);
      g.addColorStop(1, 'rgba(150, 25, 25, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * 1.2, r, 0, 0, Math.PI * 2);
      ctx.fill();
      if (temp >= HOT_THRESHOLD_C) {
        ctx.strokeStyle = '#DC3C3D';
        ctx.lineWidth = 2;
        ctx.strokeRect(cx - 72, cy - 62, 144, 124);
      }
    };
    paint();
    return replay.subscribe(paint);
  }, []);

  return <canvas ref={ref} className={className} style={{ aspectRatio: `${W} / ${H}` }} aria-hidden="true" />;
}

function drawScene(dpr: number) {
  const c = document.createElement('canvas');
  c.width = W * dpr;
  c.height = H * dpr;
  const g = c.getContext('2d')!;
  g.scale(dpr, dpr);
  const HZ = 250;
  const sky = g.createLinearGradient(0, 0, 0, HZ);
  sky.addColorStop(0, '#0B121A');
  sky.addColorStop(1, '#1C2A38');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, HZ);
  g.fillStyle = '#121A22';
  g.fillRect(0, HZ, W, H - HZ);
  g.strokeStyle = '#1A2430';
  g.lineWidth = 1;
  for (let k = -8; k <= 8; k++) line(g, 410 + k * 18, HZ, 410 + k * 120, H);
  for (const y of [272, 300, 338, 388]) line(g, 0, y, W, y);
  g.strokeStyle = '#2C3A4A';
  g.lineWidth = 3;
  for (const x of [60, 270, 470, 700]) line(g, x, HZ, x, 70);
  g.strokeStyle = '#3A4A5C';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(60, 80);
  for (const [x, y] of [[270, 95], [470, 85], [700, 98], [820, 92]] as const) g.lineTo(x, y);
  g.stroke();
  for (const [x, w, h] of [[110, 130, 96], [300, 150, 116], [530, 120, 86]] as const) {
    g.fillStyle = '#263342';
    round(g, x, HZ - h, w, h, 4);
    g.fillStyle = '#324154';
    for (let k = 0; k < 4; k++) g.fillRect(x + 10 + (k * (w - 20)) / 4, HZ - h - 18, 8, 18);
    g.fillStyle = '#1F2A37';
    for (let k = 0; k < 5; k++) g.fillRect(x + 8 + (k * (w - 16)) / 5, HZ - h + 14, 4, h - 28);
  }
  g.strokeStyle = '#2C3A4A';
  g.lineWidth = 2;
  g.setLineDash([3, 5]);
  line(g, 0, 276, W, 276);
  g.setLineDash([]);
  for (const x of [24, 646]) {
    g.fillStyle = '#1D2834';
    round(g, x, 300, 150, 70, 3);
    g.fillStyle = '#253241';
    for (let k = 0; k < 3; k++) round(g, x + 10 + (k * 130) / 3, 310, 110 / 3, 50, 2);
  }
  g.fillStyle = '#0E141B';
  round(g, 190, 352, 440, 10, 2);
  return c;
}

function line(g: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) {
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x2, y2);
  g.stroke();
}
function round(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
}
