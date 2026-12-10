/** Plugin-side entry: tiny, no dependencies. */
export * from './types';
export { parseHostMessage } from './guards';
export { connect, GridOpsClient, GridOpsError, type ConnectOptions, type Events } from './client';
