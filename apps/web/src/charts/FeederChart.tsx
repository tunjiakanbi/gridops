import { useEffect, useRef } from 'react';
import * as echarts from 'echarts/core';
import { LineChart } from 'echarts/charts';
import { AriaComponent, GridComponent, MarkLineComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { FEEDER_LIMIT_MW } from '@gridops/sim';
import { telemetry } from '../data/telemetry';
import { cssVar } from '../lib/store';
import { useTheme } from '../lib/theme';

echarts.use([LineChart, GridComponent, TooltipComponent, MarkLineComponent, AriaComponent, CanvasRenderer]);

export const FEEDERS = [
  { key: 'a', name: 'Feeder A', color: '--series-1' },
  { key: 'b', name: 'Feeder B', color: '--series-2' },
  { key: 'c', name: 'Feeder C', color: '--series-3' },
] as const;

const time = (t: number) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
const timeS = (t: number) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });

/**
 * Streaming line chart of feeder load. Subscribes to the telemetry store directly
 * and updates ECharts without re-rendering React. Downsamples with LTTB.
 */
export function FeederChart({ windowMinutes, className = '' }: { windowMinutes: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);
  const theme = useTheme();

  useEffect(() => {
    const chart = echarts.init(ref.current!, undefined, { renderer: 'canvas' });
    chartRef.current = chart;
    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(ref.current!);
    return () => {
      ro.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, []);

  // Static options follow the theme tokens.
  useEffect(() => {
    const chart = chartRef.current!;
    const v = (n: string) => cssVar(n);
    chart.setOption(
      {
        animation: false,
        aria: { enabled: true, decal: { show: false } },
        textStyle: { fontFamily: 'Inter Variable, system-ui, sans-serif' },
        grid: { left: 40, right: 78, top: 12, bottom: 24 },
        xAxis: {
          type: 'time',
          axisLine: { lineStyle: { color: v('--chart-axis') } },
          axisTick: { show: false },
          splitLine: { show: false },
          axisLabel: { color: v('--text-muted'), fontFamily: 'Roboto Mono, monospace', fontSize: 11, formatter: (t: number) => time(t), hideOverlap: true },
        },
        yAxis: {
          type: 'value',
          min: 0,
          max: 160,
          interval: 40,
          axisLine: { show: false },
          splitLine: { lineStyle: { color: v('--chart-grid') } },
          axisLabel: { color: v('--text-muted'), fontFamily: 'Roboto Mono, monospace', fontSize: 11 },
        },
        tooltip: {
          trigger: 'axis',
          backgroundColor: v('--bg-surface'),
          borderColor: v('--border-strong'),
          textStyle: { color: v('--text-primary'), fontSize: 12 },
          axisPointer: { type: 'line', lineStyle: { color: v('--text-muted'), type: 'dashed' } },
          valueFormatter: (val: unknown) => (typeof val === 'number' ? `${val.toFixed(1)} MW` : String(val)),
        },
        series: FEEDERS.map((f, i) => ({
          name: f.name,
          type: 'line',
          showSymbol: false,
          sampling: 'lttb',
          lineStyle: { width: 2, color: v(f.color) },
          itemStyle: { color: v(f.color) },
          emphasis: { disabled: true },
          endLabel: { show: true, formatter: '{a}', color: v('--text-secondary'), fontSize: 12, distance: 8 },
          labelLayout: { moveOverlap: 'shiftY' },
          markLine:
            i === 0
              ? {
                  silent: true,
                  symbol: 'none',
                  lineStyle: { color: v('--status-critical'), type: [5, 4], width: 1.5 },
                  label: { formatter: `Limit ${FEEDER_LIMIT_MW} MW`, color: v('--text-secondary'), position: 'insideStartTop', fontSize: 12, backgroundColor: v('--bg-surface'), padding: [2, 4], borderRadius: 3 },
                  data: [{ yAxis: FEEDER_LIMIT_MW }],
                }
              : undefined,
          data: [],
        })),
      },
      { notMerge: true },
    );
    update();
  }, [theme]);

  function update() {
    const chart = chartRef.current;
    if (!chart) return;
    const s = telemetry.get();
    const n = s.t.length;
    if (!n) return;
    const from = s.t[n - 1]! - windowMinutes * 60_000;
    let i0 = 0;
    while (i0 < n && s.t[i0]! < from) i0++;
    const series = FEEDERS.map(f => {
      const values = s[f.key];
      const data: [number, number][] = new Array(n - i0);
      for (let i = i0; i < n; i++) data[i - i0] = [s.t[i]!, values[i]!];
      return { data };
    });
    chart.setOption({ xAxis: { min: from, max: s.t[n - 1] }, series }, { lazyUpdate: true });
  }

  useEffect(() => {
    let last = -1;
    update();
    return telemetry.subscribe(() => {
      const v = telemetry.get().version;
      if (v !== last) {
        last = v;
        update();
      }
    });
  }, [windowMinutes]);

  return <div ref={ref} className={className} />;
}

/** Text alternative to the chart: latest values, for screen readers. */
export function FeederSummary() {
  const s = telemetry.get();
  const n = s.t.length;
  if (!n) return null;
  return (
    <table className="sr-only">
      <caption>Latest feeder load at {timeS(s.t[n - 1]!)}</caption>
      <tbody>
        {FEEDERS.map(f => (
          <tr key={f.key}>
            <th scope="row">{f.name}</th>
            <td>{s[f.key][n - 1]!.toFixed(1)} MW</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
