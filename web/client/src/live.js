// Live updates from the store server over WebSocket (CONTRACT.md, section 7).
// The hook subscribes to channels and calls onMessage for each message. When the connection
// drops, it reconnects after 1, 2, 4... seconds (10 at most) and calls onReconnect, so the
// page can fetch the state it may have missed.
import { useEffect, useRef } from 'react';

export function useLiveChannels(channels, onMessage, { onReconnect } = {}) {
  const handlers = useRef({ onMessage, onReconnect });
  handlers.current = { onMessage, onReconnect };
  const key = channels.join(',');

  useEffect(() => {
    if (!key || typeof WebSocket === 'undefined') return undefined;
    let socket = null;
    let stopped = false;
    let attempt = 0;
    let retry = null;

    function connect() {
      const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
      socket = new WebSocket(`${protocol}://${window.location.host}/ws`);
      socket.onopen = () => {
        socket.send(JSON.stringify({ type: 'subscribe', channels: key.split(',') }));
        if (attempt > 0) handlers.current.onReconnect?.();
        attempt = 0;
      };
      socket.onmessage = (message) => {
        try {
          const parsed = JSON.parse(message.data);
          if (parsed.channel) handlers.current.onMessage(parsed);
        } catch { /* not ours */ }
      };
      socket.onclose = () => {
        if (stopped) return;
        attempt += 1;
        retry = setTimeout(connect, Math.min(10000, 1000 * 2 ** (attempt - 1)));
      };
    }

    connect();
    return () => {
      stopped = true;
      clearTimeout(retry);
      socket?.close();
    };
  }, [key]);
}
