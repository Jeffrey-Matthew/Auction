import { useEffect, useRef, useState } from 'react';
import { WS_BASE } from '../context/AuthContext';

export function useWebSocket(auctionId, onMessage) {
  const [isConnected, setIsConnected] = useState(false);
  const wsRef = useRef(null);
  const reconnectTimeoutRef = useRef(null);
  const onMessageRef = useRef(onMessage);

  // Keep onMessageRef up to date with the latest callback reference
  useEffect(() => {
    onMessageRef.current = onMessage;
  }, [onMessage]);

  useEffect(() => {
    if (!auctionId) return;

    function connect() {
      // Clear any pending reconnect timeouts
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }

      console.log(`Connecting to WebSocket for auction: ${auctionId}...`);
      const socket = new WebSocket(`${WS_BASE}/ws?room=${auctionId}`);
      wsRef.current = socket;

      socket.onopen = () => {
        console.log(`WebSocket connected to room: ${auctionId}`);
        setIsConnected(true);
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (onMessageRef.current) {
            onMessageRef.current(data);
          }
        } catch (err) {
          console.error('Error parsing WebSocket message:', err);
        }
      };

      socket.onclose = (event) => {
        console.log(`WebSocket closed for room: ${auctionId}. Reconnecting in 3s...`);
        setIsConnected(false);
        wsRef.current = null;
        
        // Auto-reconnect after 3 seconds
        reconnectTimeoutRef.current = setTimeout(() => {
          connect();
        }, 3000);
      };

      socket.onerror = (err) => {
        console.error('WebSocket error:', err);
        socket.close();
      };
    }

    connect();

    // Cleanup connection on unmount or room change
    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (wsRef.current) {
        // Remove onclose listener to prevent reconnect loop during manual cleanup
        wsRef.current.onclose = null;
        wsRef.current.close();
        console.log(`WebSocket cleaned up for room: ${auctionId}`);
      }
    };
  }, [auctionId]);

  return isConnected;
}
