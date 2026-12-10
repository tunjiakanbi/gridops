import { useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from './maplibre.worker.ts?worker&url';
import { MapboxOverlay } from '@deck.gl/mapbox';
import { LineLayer, PolygonLayer, ScatterplotLayer } from '@deck.gl/layers';
import type { PickingInfo } from '@deck.gl/core';
import { getGraph, graphState } from '../graph/model';
import { cssVar, hexToRgb, useStore } from '../lib/store';
import { prefersReducedMotion, useTheme } from '../lib/theme';
import { CENTER, geoIndex } from './geo';

// CARTO's free vector base maps (attribution shown on the map).
maplibregl.setWorkerUrl(workerUrl);

const STYLE = {
  dark: 'https://basemaps.cartocdn.com/gl/dark-matter-nolabels-gl-style/style.json',
  light: 'https://basemaps.cartocdn.com/gl/positron-nolabels-gl-style/style.json',
};

type RGBA = [number, number, number, number];
const rgba = (name: string, a = 255): RGBA => {
  const [r, g, b] = hexToRgb(cssVar(name));
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255), a];
};

interface NodeDatum {
  i: number;
  pos: [number, number];
}
interface LinkDatum {
  s: [number, number];
  t: [number, number];
  kind: number;
  hl: boolean;
}

/**
 * Geospatial view of the network: MapLibre base map with deck.gl layers kept in sync
 * on top. Selection is shared with the topology graph.
 */
export default function AssetMap() {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const overlayRef = useRef<MapboxOverlay | null>(null);
  const theme = useTheme();
  const selected = useStore(graphState, s => s.selected);
  const [hover, setHover] = useState<{ x: number; y: number; id: string; status: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [baseMapDown, setBaseMapDown] = useState(false);

  const g = getGraph();
  const geo = geoIndex();

  const data = useMemo(() => {
    const at = (i: number): [number, number] => [geo.positions[i * 2]!, geo.positions[i * 2 + 1]!];
    const byType = { core: [] as NodeDatum[], sub: [] as NodeDatum[], edge: [] as NodeDatum[], alert: [] as NodeDatum[] };
    g.nodes.forEach((n, i) => {
      const d = { i, pos: at(i) };
      byType[n.type].push(d);
      if (n.status !== 'good' && n.type !== 'edge') byType.alert.push(d);
    });
    return { at, ...byType };
  }, [g, geo]);

  // Map setup.
  useEffect(() => {
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: container.current!,
        style: STYLE[theme],
        center: CENTER,
        zoom: 9.2,
        attributionControl: { compact: true },
        dragRotate: false,
        pitchWithRotate: false,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The map could not start.');
      return;
    }
    // If the base map can't load (offline, blocked), fall back to a plain background so the assets still show.
    let fellBack = false;
    map.on('error', () => {
      if (fellBack || map.isStyleLoaded()) return;
      fellBack = true;
      map.setStyle({
        version: 8,
        sources: {},
        layers: [{ id: 'background', type: 'background', paint: { 'background-color': cssVar('--map-fallback') || '#16202a' } }],
      });
      setBaseMapDown(true);
    });
    // Start framed on the whole network (unless something is already selected).
    map.once('load', () => {
      if (graphState.get().selected >= 0) return;
      const p = geoIndex().positions;
      let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
      for (let i = 0; i < p.length; i += 2) {
        w = Math.min(w, p[i]!);
        e = Math.max(e, p[i]!);
        s = Math.min(s, p[i + 1]!);
        n = Math.max(n, p[i + 1]!);
      }
      map.fitBounds([[w, s], [e, n]], { padding: 24, duration: 0 });
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');
    // Overlaid (not interleaved): deck.gl's interleaved mode reads MapLibre internals that changed in MapLibre 6.
    const overlay = new MapboxOverlay({ interleaved: false, layers: [] });
    map.addControl(overlay as unknown as maplibregl.IControl);
    mapRef.current = map;
    overlayRef.current = overlay;
    return () => {
      map.remove();
      mapRef.current = null;
      overlayRef.current = null;
    };
  }, []);

  // Base map follows the theme (the first style was set when the map was created).
  const styled = useRef(theme);
  useEffect(() => {
    if (styled.current === theme) return;
    styled.current = theme;
    mapRef.current?.setStyle(STYLE[theme]);
  }, [theme]);

  // deck.gl layers follow theme and selection.
  useEffect(() => {
    const overlay = overlayRef.current;
    if (!overlay) return;
    const color = {
      core: rgba('--accent'),
      sub: rgba('--series-1'),
      edge: rgba('--text-muted', 170),
      ring: rgba('--bg-surface'),
      link: rgba('--border-strong', 150),
      accent: rgba('--accent'),
      status: {
        good: rgba('--status-good'),
        warning: rgba('--status-warning'),
        serious: rgba('--status-serious'),
        critical: rgba('--status-critical'),
      },
    };
    const neighbors = new Set(selected >= 0 ? g.adjacency[selected] : []);
    const links: LinkDatum[] = [];
    for (let i = 0; i < g.kinds.length; i++) {
      const kind = g.kinds[i]!;
      const s = g.links[i * 2]!;
      const t = g.links[i * 2 + 1]!;
      const hl = s === selected || t === selected;
      if (kind === 2 && !hl) continue; // leaf links only for the selected node, to keep the map readable
      links.push({ s: data.at(s), t: data.at(t), kind, hl });
    }
    const nodeColor = (d: NodeDatum): RGBA => {
      const n = g.nodes[d.i]!;
      return n.status === 'good' ? color[n.type] : color.status[n.status];
    };
    const onHover = (info: PickingInfo<NodeDatum>) => {
      const d = info.object;
      setHover(d ? { x: info.x, y: info.y, id: g.nodes[d.i]!.id, status: g.nodes[d.i]!.status } : null);
    };
    const onClick = (info: PickingInfo<NodeDatum>) => {
      if (info.object) graphState.set({ selected: info.object.i });
    };
    const dim = (d: NodeDatum) => selected >= 0 && d.i !== selected && !neighbors.has(d.i);

    overlay.setProps({
      layers: [
        new PolygonLayer({
          id: 'incident-area',
          data: [{ polygon: geo.incidentHull }],
          getPolygon: (d: { polygon: [number, number][] }) => d.polygon,
          getFillColor: [...color.status.critical.slice(0, 3), 22] as RGBA,
          getLineColor: [...color.status.critical.slice(0, 3), 200] as RGBA,
          lineWidthUnits: 'pixels',
          getLineWidth: 1.5,
          stroked: true,
          filled: true,
        }),
        new LineLayer<LinkDatum>({
          id: 'links',
          data: links,
          getSourcePosition: d => d.s,
          getTargetPosition: d => d.t,
          getColor: d => (d.hl || d.kind === 0 ? color.accent : color.link),
          getWidth: d => (d.hl ? 2.5 : d.kind === 0 ? 2 : 1),
          widthUnits: 'pixels',
          updateTriggers: { getColor: [theme, selected], getWidth: [selected] },
        }),
        new ScatterplotLayer<NodeDatum>({
          id: 'edges',
          data: data.edge,
          getPosition: d => d.pos,
          getFillColor: d => (dim(d) ? [...nodeColor(d).slice(0, 3), 60] as RGBA : nodeColor(d)),
          getRadius: 1.6,
          radiusUnits: 'pixels',
          radiusMinPixels: 1,
          pickable: true,
          onHover,
          onClick,
          updateTriggers: { getFillColor: [theme, selected] },
        }),
        new ScatterplotLayer<NodeDatum>({
          id: 'alert-halos',
          data: data.alert,
          getPosition: d => d.pos,
          getLineColor: d => [...nodeColor(d).slice(0, 3), 140] as RGBA,
          getRadius: 11,
          radiusUnits: 'pixels',
          stroked: true,
          filled: false,
          lineWidthUnits: 'pixels',
          getLineWidth: 1.5,
          updateTriggers: { getLineColor: [theme] },
        }),
        new ScatterplotLayer<NodeDatum>({
          id: 'assets',
          data: [...data.sub, ...data.core],
          getPosition: d => d.pos,
          getFillColor: d => (dim(d) ? [...nodeColor(d).slice(0, 3), 70] as RGBA : nodeColor(d)),
          getLineColor: color.ring,
          getRadius: d => (g.nodes[d.i]!.type === 'core' ? 6 : 4),
          radiusUnits: 'pixels',
          stroked: true,
          lineWidthUnits: 'pixels',
          getLineWidth: 1.5,
          pickable: true,
          onHover,
          onClick,
          updateTriggers: { getFillColor: [theme, selected], getLineColor: [theme] },
        }),
        new ScatterplotLayer<NodeDatum>({
          id: 'selection',
          data: selected >= 0 ? [{ i: selected, pos: data.at(selected) }] : [],
          getPosition: d => d.pos,
          getLineColor: color.accent,
          getRadius: 13,
          radiusUnits: 'pixels',
          stroked: true,
          filled: false,
          lineWidthUnits: 'pixels',
          getLineWidth: 2,
          updateTriggers: { getLineColor: [theme] },
        }),
      ],
    });
  }, [theme, selected, data, g, geo]);

  // Bring the selected asset into view.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || selected < 0) return;
    if (!map.loaded()) {
      map.once('load', () => map.easeTo({ center: data.at(selected), zoom: 11, duration: 0 }));
      return;
    }
    const target = data.at(selected);
    const pt = map.project(target);
    const { clientWidth: w, clientHeight: h } = map.getContainer();
    if (pt.x < w * 0.15 || pt.x > w * 0.85 || pt.y < h * 0.15 || pt.y > h * 0.85 || map.getZoom() < 10) {
      map.easeTo({ center: target, zoom: Math.max(map.getZoom(), 11), duration: prefersReducedMotion() ? 0 : 800 });
    }
  }, [selected, data]);

  const sel = selected >= 0 ? g.nodes[selected] : undefined;

  if (error) {
    return <div className="grid h-full place-items-center p-6 text-center text-fg-2">The map needs WebGL, which isn't available here.</div>;
  }

  return (
    <div className="absolute inset-0">
      <div ref={container} className="h-full w-full" role="region" aria-label="Map of the synthetic Northgate network around Minneapolis–St. Paul. Asset positions are invented." />
      {hover && (
        <div className="pointer-events-none absolute z-10 rounded-md border border-line-strong bg-surface px-2 py-1 mono text-fg shadow-lg" style={{ left: hover.x + 12, top: hover.y + 12 }}>
          {hover.id} · {hover.status}
        </div>
      )}
      <div className="pointer-events-none absolute bottom-8 right-2 text-[11px] text-fg-3">
        {baseMapDown ? 'Base map unavailable · ' : ''}Synthetic asset positions
      </div>
      <p className="sr-only" aria-live="polite">
        {sel ? `Map centered on ${sel.id}.` : ''}
      </p>
    </div>
  );
}
