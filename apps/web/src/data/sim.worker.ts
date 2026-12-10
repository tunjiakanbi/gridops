/**
 * Runs the telemetry simulator in the browser when no telemetry server is reachable
 * (for example a static deployment). Emits the same messages the server sends.
 */
import { Simulator, type ServerMessage } from '@gridops/sim';

const post = (msg: ServerMessage) => (self as unknown as { postMessage(m: unknown): void }).postMessage(msg);

const SEED = 7;
const { sim, history } = Simulator.withHistory(SEED, Date.now(), 60);

post({ type: 'hello', seed: SEED, serverTime: Date.now(), you: 'local' });
post({ type: 'history', samples: history.samples, alerts: history.alerts });

setInterval(() => {
  const { frame, alerts } = sim.step(Date.now());
  post({ type: 'telemetry', frame });
  if (alerts.length) post({ type: 'alerts', alerts });
}, 500);
