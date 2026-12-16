// Thay cho transport/index.ts của pixel-agents: không có máy chủ riêng, thông điệp đến từ finsight.ts.
import type { ServerMessage } from '../../../core/src/messages.js';
import type { MessageTransport } from './types.js';

const handlers = new Set<(message: ServerMessage) => void>();

window.addEventListener('message', (event: MessageEvent) => {
  const data = event.data as { type?: unknown } | null;
  if (event.origin && event.origin !== window.location.origin) return;
  if (typeof data?.type === 'string') handlers.forEach((handle) => handle(data as ServerMessage));
});

export const transport: MessageTransport = {
  send() {},
  onMessage(handler) {
    handlers.add(handler);
    return () => handlers.delete(handler);
  },
  ready: Promise.resolve(),
  state: 'connected',
  onStateChange: () => () => {},
  dispose: () => handlers.clear(),
};
export type { MessageTransport } from './types.js';
export type { MessageTransport as CoreTransport, TransportState } from '../../../core/src/transport.js';
