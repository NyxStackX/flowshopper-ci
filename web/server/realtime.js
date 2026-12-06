// Live updates for browsers over WebSocket (path /ws). A browser subscribes to channels:
//   order:<id>    the status of one order, for the confirmation page
//   stock         stock changes of products
//   backoffice    new orders, events and counters for the back-office
// Every message is { channel, type, data, at }. See CONTRACT.md, section 7.
import { WebSocketServer } from 'ws';

const CHANNEL = /^(order:O-[\w-]+|stock|backoffice)$/;

export function createHub() {
  const subscribers = new Map();
  let server = null;

  function publish(channel, type, data) {
    const message = JSON.stringify({ channel, type, data, at: new Date().toISOString() });
    for (const socket of subscribers.get(channel) || []) {
      if (socket.readyState === socket.OPEN) socket.send(message);
    }
  }

  function subscribe(socket, channel, request, canSubscribe) {
    if (!CHANNEL.test(channel)) return false;
    // The back-office channel needs the staff session, an order channel its villager's.
    if (canSubscribe && !canSubscribe(channel, request)) return false;
    if (!subscribers.has(channel)) subscribers.set(channel, new Set());
    subscribers.get(channel).add(socket);
    return true;
  }

  function attach(httpServer, { canSubscribe } = {}) {
    server = new WebSocketServer({ server: httpServer, path: '/ws' });
    server.on('connection', (socket, request) => {
      socket.on('message', (raw) => {
        let message;
        try { message = JSON.parse(raw); } catch { return; }
        if (message?.type !== 'subscribe' || !Array.isArray(message.channels)) return;
        const accepted = message.channels.filter((channel) => subscribe(socket, channel, request, canSubscribe));
        socket.send(JSON.stringify({ channel: null, type: 'subscribed', data: { channels: accepted }, at: new Date().toISOString() }));
      });
      socket.on('close', () => {
        for (const set of subscribers.values()) set.delete(socket);
      });
    });
    return server;
  }

  return {
    publish,
    attach,
    subscriberCount(channel) { return subscribers.get(channel)?.size || 0; },
    close() { server?.close(); },
  };
}
