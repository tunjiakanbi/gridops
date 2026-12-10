import { useEffect, useRef, useState } from 'react';
import { cssVar, hexToRgb, useStore } from '../lib/store';
import { prefersReducedMotion, useTheme } from '../lib/theme';
import { GraphRenderer, LINE_HIDDEN, LINE_HIGHLIGHT, type Colors, type View } from './renderer';
import { KIND, getGraph, graphState, onPositions } from './model';
import { IconFit, IconMinus, IconPlus } from '../ui/icons';
import { STATUS_DOT } from '../ui/primitives';

export interface GraphStats {
  fps: number;
  frameMs: number;
  drawCalls: number;
  nodes: number;
  links: number;
}

interface Props {
  /** Accessible description of what the graph shows. */
  label: string;
  onStats?: (s: GraphStats) => void;
  showCoreLabels?: boolean;
  className?: string;
}

const RADIUS = { core: 7, sub: 4.5, edge: 2.2 } as const;

export function GraphView({ label, onStats, showCoreLabels = true, className = '' }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const calloutRef = useRef<HTMLDivElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const theme = useTheme();
  const state = useStore(graphState, s => s);
  const [error, setError] = useState<string | null>(null);

  // Mutable render state lives in refs so the frame loop never waits on React.
  const r = useRef({
    renderer: null as GraphRenderer | null,
    view: { scale: 0.2, tx: 0, ty: 0, width: 300, height: 200, dpr: 1 } as View,
    fitted: false,
    userMoved: false,
    wasSettled: false,
    colors: null as Colors | null,
    bg: [0, 0, 0] as [number, number, number],
    lineKinds: new Uint8Array(0),
    dirtyPositions: true,
    dirtyFrame: true,
    hovered: -1,
    frames: 0,
    frameMsTotal: 0,
    lastStats: performance.now(),
    onStats,
  });
  r.current.onStats = onStats;

  // Create renderer once.
  useEffect(() => {
    const g = getGraph();
    try {
      const renderer = new GraphRenderer(canvasRef.current!);
      renderer.setGraph(g.nodes.length, g.links);
      r.current.renderer = renderer;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'WebGL2 is not available.');
      return;
    }
    const off = onPositions(() => {
      r.current.dirtyPositions = true;
      r.current.dirtyFrame = true;
    });
    const ro = new ResizeObserver(entries => {
      const box = entries[0]!.contentRect;
      const v = r.current.view;
      v.width = Math.max(1, box.width);
      v.height = Math.max(1, box.height);
      v.dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (!r.current.fitted) fit();
      r.current.dirtyFrame = true;
    });
    ro.observe(wrapRef.current!);
    return () => {
      off();
      ro.disconnect();
      r.current.renderer?.dispose();
      r.current.renderer = null;
    };
  }, []);

  // Colors follow the theme tokens.
  useEffect(() => {
    const rgb = (n: string) => hexToRgb(cssVar(n));
    r.current.colors = { ring: rgb('--bg-surface'), link: rgb('--border-strong'), accent: rgb('--accent'), select: rgb('--accent') };
    r.current.bg = rgb('--bg-surface');
    applyStyle();
  }, [theme]);

  // Node styles and link kinds follow filters and selection.
  useEffect(() => {
    applyStyle();
  }, [state.visible, state.selected]);

  // Bring a selected node into view when it is off screen or under the edges (for example after a search).
  useEffect(() => {
    if (state.selected < 0) return;
    const g = getGraph();
    const v = r.current.view;
    const x = g.positions[state.selected * 2]! * v.scale + v.tx;
    const y = g.positions[state.selected * 2 + 1]! * v.scale + v.ty;
    const mx = v.width * 0.2;
    const my = v.height * 0.2;
    if (x < mx || x > v.width - mx || y < my || y > v.height - my) {
      v.tx += v.width / 2 - x;
      v.ty += v.height / 2 - y;
      r.current.userMoved = true;
      r.current.dirtyFrame = true;
    }
  }, [state.selected]);

  function applyStyle() {
    const renderer = r.current.renderer;
    if (!renderer) return;
    const g = getGraph();
    const { visible, selected } = graphState.get();
    const rgb = (n: string) => hexToRgb(cssVar(n));
    const palette = {
      core: rgb('--accent'),
      sub: rgb('--series-1'),
      edge: rgb('--text-muted'),
      warning: rgb('--status-warning'),
      serious: rgb('--status-serious'),
      critical: rgb('--status-critical'),
    };
    const n = g.nodes.length;
    const style = new Float32Array(n * 4);
    const flags = new Float32Array(n);
    const neighbors = new Set(selected >= 0 ? g.adjacency[selected] : []);
    for (let i = 0; i < n; i++) {
      const node = g.nodes[i]!;
      const c = node.status === 'good' ? palette[node.type] : palette[node.status];
      style[i * 4] = c[0];
      style[i * 4 + 1] = c[1];
      style[i * 4 + 2] = c[2];
      style[i * 4 + 3] = RADIUS[node.type];
      let f = 0;
      if (node.type !== 'edge') f += 1;
      if (node.status !== 'good' && node.type !== 'edge') f += 2;
      if (!visible[node.type]) f += 4;
      if (i === selected) f += 8;
      if (visible.alertingOnly && node.status === 'good' && i !== selected && !neighbors.has(i)) f += 16;
      flags[i] = f;
    }
    renderer.setNodeStyle(style, flags);

    const kinds = new Uint8Array(g.kinds.length);
    for (let i = 0; i < g.kinds.length; i++) {
      const s = g.links[i * 2]!;
      const t = g.links[i * 2 + 1]!;
      const a = g.nodes[s]!;
      const b = g.nodes[t]!;
      let k: number = g.kinds[i]!;
      if (!visible[a.type] || !visible[b.type]) k = LINE_HIDDEN;
      else if (selected >= 0 && (s === selected || t === selected)) k = LINE_HIGHLIGHT;
      else if (!visible.healthyLinks && k !== KIND.backbone && a.status === 'good' && b.status === 'good') k = LINE_HIDDEN;
      kinds[i] = k;
    }
    r.current.lineKinds = kinds;
    r.current.dirtyPositions = true;
    r.current.dirtyFrame = true;
  }

  function fit() {
    const g = getGraph();
    const p = g.positions;
    // Fit to the 2nd–98th percentile so a few far-flung nodes don't shrink everything else.
    const xs = new Float32Array(g.nodes.length);
    const ys = new Float32Array(g.nodes.length);
    for (let i = 0; i < g.nodes.length; i++) {
      xs[i] = p[i * 2]!;
      ys[i] = p[i * 2 + 1]!;
    }
    xs.sort();
    ys.sort();
    const q = (a: Float32Array, f: number) => a[Math.min(a.length - 1, Math.floor(a.length * f))]!;
    const minX = q(xs, 0.02), maxX = q(xs, 0.98), minY = q(ys, 0.02), maxY = q(ys, 0.98);
    const v = r.current.view;
    const pad = 32;
    const scale = Math.min((v.width - pad * 2) / (maxX - minX || 1), (v.height - pad * 2) / (maxY - minY || 1));
    v.scale = Math.max(0.02, Math.min(4, scale));
    v.tx = v.width / 2 - ((minX + maxX) / 2) * v.scale;
    v.ty = v.height / 2 - ((minY + maxY) / 2) * v.scale;
    r.current.fitted = true;
    r.current.dirtyFrame = true;
  }

  function zoomAt(factor: number, cx: number, cy: number) {
    r.current.userMoved = true;
    const v = r.current.view;
    const next = Math.max(0.02, Math.min(6, v.scale * factor));
    const k = next / v.scale;
    v.tx = cx - (cx - v.tx) * k;
    v.ty = cy - (cy - v.ty) * k;
    v.scale = next;
    r.current.dirtyFrame = true;
  }

  function pick(cx: number, cy: number): number {
    const g = getGraph();
    const { visible } = graphState.get();
    const v = r.current.view;
    const wx = (cx - v.tx) / v.scale;
    const wy = (cy - v.ty) / v.scale;
    let best = -1;
    let bestD = Infinity;
    const p = g.positions;
    const zoomR = Math.min(2, Math.max(0.6, Math.sqrt(v.scale)));
    for (let i = 0; i < g.nodes.length; i++) {
      const node = g.nodes[i]!;
      if (!visible[node.type]) continue;
      const dx = p[i * 2]! - wx;
      const dy = p[i * 2 + 1]! - wy;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best < 0) return -1;
    const rpx = RADIUS[g.nodes[best]!.type] * zoomR + 5;
    return Math.sqrt(bestD) * v.scale <= rpx ? best : -1;
  }

  // Frame loop.
  useEffect(() => {
    let raf = 0;
    const reduced = prefersReducedMotion();
    const start = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const st = r.current;
      const renderer = st.renderer;
      if (!renderer || !st.colors) return;
      const gs = graphState.get();
      if (!st.fitted && gs.ready) fit();
      // Re-fit once when the layout first settles, unless the user has already panned or zoomed.
      if (gs.settled && !st.wasSettled) {
        st.wasSettled = true;
        if (!st.userMoved) fit();
      }
      const animate = !reduced;
      if (!animate && !st.dirtyFrame && !st.dirtyPositions) return;
      const t0 = performance.now();
      const g = getGraph();
      if (st.dirtyPositions) {
        renderer.setPositions(g.positions, st.lineKinds.length ? st.lineKinds : g.kinds);
        st.dirtyPositions = false;
      }
      renderer.render(st.view, st.colors, st.bg, reduced ? 0 : (now - start) / 1000);
      st.dirtyFrame = false;
      positionOverlays();
      st.frames++;
      st.frameMsTotal += performance.now() - t0;
      if (now - st.lastStats >= 500) {
        const secs = (now - st.lastStats) / 1000;
        st.onStats?.({
          fps: Math.round(st.frames / secs),
          frameMs: st.frames ? st.frameMsTotal / st.frames : 0,
          drawCalls: renderer.drawCalls,
          nodes: g.nodes.length,
          links: g.kinds.length,
        });
        st.frames = 0;
        st.frameMsTotal = 0;
        st.lastStats = now;
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  function positionOverlays() {
    const g = getGraph();
    const v = r.current.view;
    const toScreen = (i: number) => [g.positions[i * 2]! * v.scale + v.tx, g.positions[i * 2 + 1]! * v.scale + v.ty] as const;
    const { selected } = graphState.get();
    const callout = calloutRef.current;
    if (callout) {
      if (selected >= 0) {
        const [x, y] = toScreen(selected);
        callout.style.transform = `translate(${Math.round(x + 14)}px, ${Math.round(y - 34)}px)`;
        callout.hidden = false;
      } else callout.hidden = true;
    }
    const tip = tipRef.current;
    if (tip) {
      const h = r.current.hovered;
      if (h >= 0 && h !== selected) {
        const [x, y] = toScreen(h);
        tip.style.transform = `translate(${Math.round(x + 12)}px, ${Math.round(y + 10)}px)`;
        tip.hidden = false;
      } else tip.hidden = true;
    }
    const labels = labelsRef.current;
    if (labels) {
      const show = showCoreLabels && v.scale > 0.22;
      labels.hidden = !show;
      if (show) {
        let k = 0;
        for (let i = 0; i < g.nodes.length && k < labels.children.length; i++) {
          if (g.nodes[i]!.type !== 'core') continue;
          const [x, y] = toScreen(i);
          (labels.children[k] as HTMLElement).style.transform = `translate(${Math.round(x + 10)}px, ${Math.round(y - 22)}px)`;
          k++;
        }
      }
    }
  }

  // Pointer and keyboard interaction.
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);

  const local = (e: { clientX: number; clientY: number }) => {
    const rect = wrapRef.current!.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top] as const;
  };

  const onPointerDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (d) {
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (Math.abs(dx) + Math.abs(dy) > 2) d.moved = true;
      if (d.moved) {
        r.current.userMoved = true;
        r.current.view.tx += dx;
        r.current.view.ty += dy;
        d.x = e.clientX;
        d.y = e.clientY;
        r.current.dirtyFrame = true;
        return;
      }
    }
    const [x, y] = local(e);
    const h = pick(x, y);
    if (h !== r.current.hovered) {
      r.current.hovered = h;
      setHoverId(h >= 0 ? getGraph().nodes[h]!.id : null);
      r.current.dirtyFrame = true;
    }
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (d && !d.moved) {
      const [x, y] = local(e);
      const i = pick(x, y);
      graphState.set({ selected: i });
    }
  };
  useEffect(() => {
    const el = wrapRef.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const [x, y] = local(e);
      zoomAt(Math.exp(-e.deltaY * 0.0015), x, y);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const v = r.current.view;
    const step = 60;
    if (e.key === '+' || e.key === '=') zoomAt(1.25, v.width / 2, v.height / 2);
    else if (e.key === '-') zoomAt(0.8, v.width / 2, v.height / 2);
    else if (e.key === 'ArrowLeft') v.tx += step;
    else if (e.key === 'ArrowRight') v.tx -= step;
    else if (e.key === 'ArrowUp') v.ty += step;
    else if (e.key === 'ArrowDown') v.ty -= step;
    else if (e.key === '0') fit();
    else if (e.key === 'Escape') graphState.set({ selected: -1 });
    else return;
    e.preventDefault();
    r.current.dirtyFrame = true;
  };

  const g = getGraph();
  const selectedNode = state.selected >= 0 ? g.nodes[state.selected] : undefined;
  const cores = g.nodes.filter(n => n.type === 'core');

  if (error) {
    return (
      <div className={`grid place-items-center text-center p-6 text-fg-2 ${className}`}>
        <p>
          The topology view needs WebGL2, which isn't available here.
          <br />
          <span className="text-fg-3">{error}</span>
        </p>
      </div>
    );
  }

  return (
    <div ref={wrapRef} className={`overflow-hidden select-none touch-none ${className.includes('absolute') ? '' : 'relative'} ${className}`}>
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full cursor-grab active:cursor-grabbing"
        role="img"
        aria-label={label}
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={() => {
          r.current.hovered = -1;
          setHoverId(null);
        }}
        onKeyDown={onKeyDown}
      />
      <div ref={labelsRef} aria-hidden="true" className="pointer-events-none absolute inset-0">
        {cores.map(c => (
          <span key={c.id} className="mono absolute left-0 top-0 text-fg-2 will-change-transform">
            {c.id}
          </span>
        ))}
      </div>
      <div ref={tipRef} hidden aria-hidden="true" className="pointer-events-none absolute left-0 top-0 rounded-md border border-line-strong bg-surface px-2 py-1 mono text-fg shadow-lg">
        {hoverId}
      </div>
      <div ref={calloutRef} hidden className="pointer-events-none absolute left-0 top-0 flex items-center gap-1.5 rounded-md border border-accent bg-surface px-2 py-1 shadow-lg">
        {selectedNode && (
          <>
            <span aria-hidden="true" className={`size-1.5 rounded-full ${selectedNode.status === 'good' ? 'bg-accent' : STATUS_DOT[selectedNode.status]}`} />
            <span className="mono font-medium text-fg">{selectedNode.id}</span>
          </>
        )}
      </div>
      <div className="absolute bottom-3 right-3 flex flex-col gap-1.5">
        <CanvasButton label="Zoom in" onClick={() => zoomAt(1.3, r.current.view.width / 2, r.current.view.height / 2)}>
          <IconPlus />
        </CanvasButton>
        <CanvasButton label="Zoom out" onClick={() => zoomAt(1 / 1.3, r.current.view.width / 2, r.current.view.height / 2)}>
          <IconMinus />
        </CanvasButton>
        <CanvasButton label="Fit to view" onClick={fit}>
          <IconFit />
        </CanvasButton>
      </div>
      <p className="sr-only" aria-live="polite">
        {selectedNode ? `Selected ${selectedNode.id}, ${selectedNode.type}, status ${selectedNode.status}.` : ''}
      </p>
    </div>
  );
}

function CanvasButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="grid size-8 place-items-center rounded-md border border-line bg-surface text-fg-2 hover:text-fg hover:border-line-strong"
    >
      {children}
    </button>
  );
}
