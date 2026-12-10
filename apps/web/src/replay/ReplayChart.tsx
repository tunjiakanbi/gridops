import { useEffect, useRef } from 'react';
import * as echarts from 'echarts/core';
import { LineChart, ScatterChart } from 'echarts/charts';
import { AriaComponent, DataZoomComponent, GridComponent, MarkLineComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { FEEDER_LIMIT_MW, type AlertEvent } from '@gridops/sim';
import { FEEDERS } from '../charts/FeederChart';
import { cssVar } from '../lib/store';
import { useTheme } from '../lib/theme';
import { clock, replay, seek } from './state';

echarts.use([LineChart, ScatterChart, GridComponent, TooltipComponent, MarkLineComponent, DataZoomComponent, AriaComponent, CanvasRenderer]);

const SEVERITY_VAR: Record<AlertEvent['severity'], string> = {
  good: '--status-good',
  warning: '--status-warning',
  serious: '--status-serious',
  critical: '--status-critical',
};
const EVENT_ROW = 150;

/**
 * Recorded feeder load with event markers, a playhead and an overview strip for zooming.
 * Click anywhere on the plot to move the playhead there.
 */
export function ReplayChart({ className = '' }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);
  const theme = useTheme();

  useEffect(() => {
    const chart = echarts.init(ref.current!, undefined, { renderer: 'canvas' });
    chartRef.current = chart;
    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(ref.current!);
    chart.getZr().on('click', e => {
      if (!chart.containPixel({ gridIndex: 0 }, [e.offsetX, e.offsetY])) return;
      const [t] = chart.convertFromPixel({ gridIndex: 0 }, [e.offsetX, e.offsetY]) as number[];
      if (t !== undefined) seek(t);
    });
    return () => {
      ro.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    const chart = chartRef.current!;
    const v = cssVar;
    const { rec } = replay.get();
    chart.setOption(
      {
        animation: false,
        aria: { enabled: true, decal: { show: false } },
        textStyle: { fontFamily: 'Inter Variable, system-ui, sans-serif' },
        grid: { left: 44, right: 16, top: 12, bottom: 64 },
        xAxis: {
          type: 'time',
          min: rec.start,
          max: rec.end,
          axisLine: { lineStyle: { color: v('--chart-axis') } },
          axisTick: { show: false },
          splitLine: { show: false },
          axisLabel: { color: v('--text-muted'), fontFamily: 'Roboto Mono, monospace', fontSize: 11, formatter: (t: number) => clock(t).slice(0, 5), hideOverlap: true },
        },
        yAxis: {
          type: 'value',
          min: 0,
          max: 160,
          interval: 40,
          splitLine: { lineStyle: { color: v('--chart-grid') } },
          axisLabel: { color: v('--text-muted'), fontFamily: 'Roboto Mono, monospace', fontSize: 11 },
        },
        tooltip: {
          trigger: 'item',
          backgroundColor: v('--bg-surface'),
          borderColor: v('--border-strong'),
          textStyle: { color: v('--text-primary'), fontSize: 12 },
          formatter: (p: { seriesName: string; data: { alert?: AlertEvent } }) =>
            p.data?.alert ? `${clock(p.data.alert.t)}<br/><b>${escapeHtml(p.data.alert.title)}</b>` : p.seriesName,
        },
        dataZoom: [
          { type: 'inside', xAxisIndex: 0, filterMode: 'none' },
          {
            type: 'slider',
            xAxisIndex: 0,
            height: 28,
            bottom: 8,
            filterMode: 'none',
            borderColor: v('--border-default'),
            backgroundColor: v('--bg-raised'),
            fillerColor: 'rgba(59, 201, 219, 0.14)',
            handleStyle: { color: v('--accent'), borderColor: v('--accent') },
            moveHandleStyle: { color: v('--accent') },
            dataBackground: { lineStyle: { color: v('--text-muted') }, areaStyle: { opacity: 0 } },
            selectedDataBackground: { lineStyle: { color: v('--accent') }, areaStyle: { opacity: 0 } },
            textStyle: { color: v('--text-muted'), fontSize: 10 },
            labelFormatter: (t: number) => clock(t),
          },
        ],
        series: [
          ...FEEDERS.map((f, i) => ({
            name: f.name,
            type: 'line',
            showSymbol: false,
            silent: true,
            lineStyle: { width: 2, color: v(f.color) },
            itemStyle: { color: v(f.color) },
            data: rec.samples.map(s => [s.t, s[f.key]]),
            markLine:
              i === 0
                ? {
                    silent: true,
                    symbol: 'none',
                    lineStyle: { color: v('--status-critical'), type: [5, 4], width: 1.5 },
                    label: { formatter: `Limit ${FEEDER_LIMIT_MW} MW`, color: v('--text-secondary'), position: 'insideStartTop', fontSize: 12, backgroundColor: v('--bg-surface'), padding: [2, 4] },
                    data: [{ yAxis: FEEDER_LIMIT_MW }],
                  }
                : undefined,
          })),
          {
            name: 'Events',
            type: 'scatter',
            symbol: 'diamond',
            symbolSize: 11,
            z: 5,
            data: rec.alerts.map(a => ({
              value: [a.t, EVENT_ROW],
              alert: a,
              itemStyle: { color: v(SEVERITY_VAR[a.severity]), borderColor: v('--bg-surface'), borderWidth: 1.5 },
            })),
          },
          {
            name: 'Playhead',
            type: 'line',
            data: [],
            silent: true,
            markLine: { symbol: ['circle', 'none'], symbolSize: 9, silent: true, animation: false, label: { show: false }, lineStyle: { color: v('--accent'), width: 2, type: 'solid' }, data: [{ xAxis: replay.get().t }] },
          },
        ],
      },
      { notMerge: true },
    );
  }, [theme]);

  // Move the playhead without re-rendering React.
  useEffect(() => {
    let last = -1;
    return replay.subscribe(() => {
      const t = replay.get().t;
      if (Math.abs(t - last) < 40) return;
      last = t;
      chartRef.current?.setOption({ series: [{}, {}, {}, {}, { markLine: { data: [{ xAxis: t }] } }] }, { lazyUpdate: true });
    });
  }, []);

  return <div ref={ref} className={className} />;
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
