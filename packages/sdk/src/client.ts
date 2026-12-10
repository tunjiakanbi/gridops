import { parseHostMessage } from './guards';
import { PROTOCOL_VERSION, type Alert, type Asset, type Permission, type Telemetry, type Theme } from './types';

export interface Events {
  telemetry: Telemetry;
  alerts: Alert[];
  selection: Asset | null;
  theme: Theme;
}

/** Thrown when the host refuses a request, for example because a permission is missing. */
export class GridOpsError extends Error {
  override name = 'GridOpsError';
}

export interface ConnectOptions {
  /** Apply the host's theme tokens to this document as CSS custom properties. Default true. */
  applyTheme?: boolean;
  /** Give up if the host doesn't connect in time. Default 10 s. */
  timeoutMs?: number;
  /** Keep the panel as tall as this page's content. Default true. */
  autoResize?: boolean;
}

/**
 * A plugin's connection to GridOps.
 *
 * ```ts
 * const gridops = await connect();
 * gridops.on('telemetry', t => render(t.feeders));
 * await gridops.selectAsset('SUB-114'); // needs selection:write
 * ```
 */
export class GridOpsClient {
  private listeners: { [K in keyof Events]: Set<(v: Events[K]) => void> } = {
    telemetry: new Set(),
    alerts: new Set(),
    selection: new Set(),
    theme: new Set(),
  };
  private last: Partial<Events> = {};
  private pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  private nextId = 1;

  /** @internal */
  constructor(
    private port: MessagePort,
    readonly pluginId: string,
    readonly permissions: readonly Permission[],
    theme: Theme,
    private applyTheme: boolean,
  ) {
    this.setTheme(theme);
    port.onmessage = e => this.receive(e.data);
  }

  /** True if the host granted this permission. */
  can(permission: Permission) {
    return this.permissions.includes(permission);
  }

  /** Subscribe to a stream. Calls back immediately with the latest value, if any. Returns an unsubscribe function. */
  on<K extends keyof Events>(event: K, callback: (value: Events[K]) => void): () => void {
    this.listeners[event].add(callback);
    if (event in this.last) callback(this.last[event] as Events[K]);
    return () => this.listeners[event].delete(callback);
  }

  /** Select an asset in GridOps (or pass null to clear). Needs `selection:write`. */
  selectAsset(id: string | null): Promise<void> {
    return this.request('selectAsset', { id }) as Promise<void>;
  }

  /** The asset currently selected in GridOps. Needs `selection:read`. */
  getSelection(): Promise<Asset | null> {
    return this.request('getSelection', {}) as Promise<Asset | null>;
  }

  /** Ask the host to resize this plugin's panel. */
  resize(height: number) {
    this.port.postMessage({ type: 'resize', height: Math.round(height) });
  }

  private request(method: string, params: unknown) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.port.postMessage({ type: 'request', id, method, params });
    });
  }

  private setTheme(theme: Theme) {
    this.last.theme = theme;
    if (!this.applyTheme || typeof document === 'undefined') return;
    const root = document.documentElement;
    root.dataset.theme = theme.mode;
    root.style.colorScheme = theme.mode;
    for (const [k, v] of Object.entries(theme.tokens)) root.style.setProperty(k, v);
  }

  private emit<K extends keyof Events>(event: K, value: Events[K]) {
    this.last[event] = value;
    for (const cb of this.listeners[event]) cb(value);
  }

  private receive(raw: unknown) {
    const msg = parseHostMessage(raw);
    if (!msg) return;
    switch (msg.type) {
      case 'telemetry':
        return this.emit('telemetry', msg.data);
      case 'alerts':
        return this.emit('alerts', msg.data);
      case 'selection':
        return this.emit('selection', msg.data);
      case 'theme':
        this.setTheme(msg.data);
        return this.emit('theme', msg.data);
      case 'response': {
        const p = this.pending.get(msg.id);
        if (!p) return;
        this.pending.delete(msg.id);
        if (msg.ok) p.resolve(msg.result ?? undefined);
        else p.reject(new GridOpsError(msg.error ?? 'Request refused'));
        return;
      }
    }
  }
}

/**
 * Connect to the GridOps host. Resolves once the host has sent its private channel
 * and the initial state (granted permissions and theme).
 */
export function connect(options: ConnectOptions = {}): Promise<GridOpsClient> {
  const { applyTheme = true, timeoutMs = 10_000, autoResize = true } = options;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      window.removeEventListener('message', onMessage);
      reject(new GridOpsError('GridOps host did not connect. Is this page running inside GridOps?'));
    }, timeoutMs);

    function onMessage(e: MessageEvent) {
      // Only the parent window may hand us the channel, and only once.
      if (e.source !== window.parent || (e.data as { type?: string })?.type !== 'gridops:connect') return;
      const port = e.ports[0];
      if (!port) return;
      window.removeEventListener('message', onMessage);
      port.onmessage = ev => {
        const init = parseHostMessage(ev.data);
        if (!init || init.type !== 'init') return;
        clearTimeout(timer);
        const client = new GridOpsClient(port, init.pluginId, init.granted, init.theme, applyTheme);
        if (autoResize && typeof ResizeObserver !== 'undefined') {
          // Measure the body, not the document: the document is at least as tall as the frame, so it could never shrink.
          let last = 0;
          new ResizeObserver(() => {
            const h = Math.ceil(document.body.getBoundingClientRect().height);
            if (Math.abs(h - last) > 1) client.resize((last = h));
          }).observe(document.body);
        }
        resolve(client);
      };
      port.start();
      port.postMessage({ type: 'ready', protocol: PROTOCOL_VERSION });
    }
    window.addEventListener('message', onMessage);
  });
}
