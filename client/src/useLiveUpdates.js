import { useEffect, useRef, useCallback } from 'react';
import { getWebSocketUrl } from './api';

/**
 * Subscribe to WebSocket for skills/config updates and call refetch when type matches.
 * @param {(type: 'skills' | 'config') => void} onUpdate - called with type when server broadcasts
 */
export function useLiveUpdates(onUpdate) {
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;

  useEffect(() => {
    const wsUrl = getWebSocketUrl();
    const ws = new WebSocket(wsUrl);

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg && typeof msg.type === 'string') onUpdateRef.current(msg.type);
      } catch (_) {}
    };

    return () => ws.close();
  }, []);
}
