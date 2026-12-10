import { recordIncident, sampleIndexAt, type IncidentRecording } from '@gridops/sim';
import { createStore, useStore } from '../lib/store';

export const SPEEDS = [0.5, 1, 2, 4] as const;
export type Speed = (typeof SPEEDS)[number];

export interface ReplayState {
  rec: IncidentRecording;
  t: number; // playhead, ms since epoch
  playing: boolean;
  speed: Speed;
}

function initial(): ReplayState {
  const rec = recordIncident(7, Date.now());
  // ?t=<seconds from start> opens the replay at a shared moment.
  const param = Number(new URLSearchParams(location.search).get('t'));
  const t = Number.isFinite(param) && param > 0 ? Math.min(rec.end, rec.start + param * 1000) : rec.peak - 60_000;
  return { rec, t, playing: false, speed: 2 };
}

export const replay = createStore<ReplayState>(initial());
export const useReplay = <S>(selector: (s: ReplayState) => S) => useStore(replay, selector);

export const seek = (t: number) => {
  const { rec } = replay.get();
  replay.set({ t: Math.max(rec.start, Math.min(rec.end, Math.round(t))) });
};
export const step = (seconds: number) => seek(replay.get().t + seconds * 1000);
export const setSpeed = (speed: Speed) => replay.set({ speed });

export function togglePlay() {
  const s = replay.get();
  if (s.playing) replay.set({ playing: false });
  else replay.set({ playing: true, t: s.t >= s.rec.end ? s.rec.start : s.t });
}

/** Feeder values at the playhead. */
export function sampleAt(s: ReplayState) {
  return s.rec.samples[sampleIndexAt(s.rec.samples, s.t)]!;
}

/** The most recent alert at or before the playhead, or -1. */
export function currentAlertIndex(s: ReplayState) {
  let idx = -1;
  s.rec.alerts.forEach((a, i) => {
    if (a.t <= s.t) idx = i;
  });
  return idx;
}

// Playback clock: advances the playhead by real time × speed.
let raf = 0;
let last = 0;
replay.subscribe(() => {
  const s = replay.get();
  if (s.playing && !raf) {
    last = performance.now();
    const tick = (now: number) => {
      const st = replay.get();
      if (!st.playing) {
        raf = 0;
        return;
      }
      const next = st.t + (now - last) * st.speed;
      last = now;
      if (next >= st.rec.end) {
        replay.set({ t: st.rec.end, playing: false });
        raf = 0;
        return;
      }
      replay.set({ t: next });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }
});

export const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour12: false });
export const duration = (ms: number) => {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)} min ${s % 60} s`;
};
