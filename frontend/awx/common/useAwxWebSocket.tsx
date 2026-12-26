import {
  createContext,
  Dispatch,
  ReactNode,
  SetStateAction,
  useContext,
  useEffect,
  useState,
} from 'react';
import useReactWebSocket, { ReadyState } from 'react-use-websocket';
import { WebSocketHook } from 'react-use-websocket/dist/lib/types';
import { getCookie } from '../../common/crud/cookie';

interface Subscriptions {
  [group: string]: { [event: string]: number };
}
type IWebSocket = WebSocketHook<unknown, MessageEvent<unknown> | null> & {
  setSubscriptions: Dispatch<SetStateAction<Subscriptions>>;
};

const WebSocketContext = createContext<IWebSocket>({
  sendMessage: () => null,
  sendJsonMessage: () => null,
  lastMessage: null,
  lastJsonMessage: null,
  readyState: ReadyState.UNINSTANTIATED,
  getWebSocket: () => null,
  setSubscriptions: () => null,
});

function useWebSocket() {
  return useContext(WebSocketContext);
}

/** The pause before a new attempt to connect: 1, 2, 4, 8, 16 seconds, and then 30 seconds. */
export function getReconnectInterval(lastAttemptNumber: number) {
  return Math.min(1000 * 2 ** lastAttemptNumber, 30000);
}

export function WebSocketProvider(props: { children?: ReactNode }) {
  const [webSocketUrl, setWebSocketUrl] = useState<string | null>(null);
  const [baseUrl, setBaseUrl] = useState<string | null>(null);
  const webSocket = useReactWebSocket(webSocketUrl, {
    shouldReconnect: () => true,
    // Live updates keep trying, with pauses that grow up to 30 seconds.
    reconnectAttempts: Number.MAX_SAFE_INTEGER,
    reconnectInterval: getReconnectInterval,
  });
  const [subscriptions, setSubscriptions] = useState<Subscriptions>({});

  useEffect(() => {
    const loc = window.location;
    let new_uri: string;
    if (loc.protocol === 'https:') {
      new_uri = 'wss:';
    } else {
      new_uri = 'ws:';
    }
    new_uri += '//' + loc.host;
    new_uri += process.env.AWX_WEBSOCKET_PREFIX;
    setBaseUrl(new_uri);
    setWebSocketUrl(new_uri);
  }, []);

  const { sendMessage, readyState } = webSocket;

  // When the browser comes online or the page is shown again, a connection that is closed does
  // not wait for its next attempt. The address is cleared and set again, which connects at once.
  useEffect(() => {
    if (webSocketUrl === null && baseUrl) setWebSocketUrl(baseUrl);
  }, [webSocketUrl, baseUrl]);
  const isClosed = readyState === ReadyState.CLOSED || readyState === ReadyState.CLOSING;
  useEffect(() => {
    if (!baseUrl) return;
    const reconnect = () => {
      if (document.visibilityState === 'hidden' || !isClosed) return;
      setWebSocketUrl(null);
    };
    window.addEventListener('online', reconnect);
    document.addEventListener('visibilitychange', reconnect);
    return () => {
      window.removeEventListener('online', reconnect);
      document.removeEventListener('visibilitychange', reconnect);
    };
  }, [baseUrl, isClosed]);

  useEffect(() => {
    const csrftoken = getCookie('csrftoken');
    if (csrftoken && readyState === ReadyState.OPEN) {
      const groups = Object.keys(subscriptions).reduce<{ [group: string]: string[] }>(
        (groups, group) => {
          groups[group] = Object.keys(subscriptions[group]);
          return groups;
        },
        {}
      );
      sendMessage(JSON.stringify({ groups, xrftoken: csrftoken }));
    }
  }, [sendMessage, subscriptions, readyState]);

  return (
    <WebSocketContext.Provider value={{ ...webSocket, setSubscriptions }}>
      {props.children}
    </WebSocketContext.Provider>
  );
}

export function useAwxWebSocketSubscription(
  events: { [group: string]: string[] | number[] },
  onMessage: (message: unknown) => void
) {
  const [evts] = useState(() => events);
  const { sendMessage, lastJsonMessage, lastMessage, readyState, setSubscriptions } =
    useWebSocket();

  useEffect(() => {
    setSubscriptions((subscriptions) => {
      subscriptions = { ...subscriptions };
      for (const group of Object.keys(evts)) {
        let subscriptionsEvents = subscriptions[group];
        if (!subscriptionsEvents) {
          subscriptionsEvents = {};
          subscriptions[group] = subscriptionsEvents;
        }
        for (const event of evts[group]) {
          subscriptionsEvents[event] = (subscriptionsEvents[event] ?? 0) + 1;
        }
      }
      return subscriptions;
    });
    return () => {
      setSubscriptions((subscriptions) => {
        subscriptions = { ...subscriptions };
        for (const group of Object.keys(evts)) {
          const subscriptionsEvents = subscriptions[group];
          if (subscriptionsEvents) {
            for (const event of evts[group]) {
              subscriptionsEvents[event] = (subscriptionsEvents[event] ?? 0) - 1;
              if (subscriptionsEvents[event] === 0) {
                delete subscriptionsEvents[event];
              }
            }
            if (Object.keys(subscriptionsEvents).length === 0) {
              delete subscriptions[group];
            }
          }
        }
        return subscriptions;
      });
    };
  }, [evts, setSubscriptions]);

  useEffect(() => {
    onMessage(lastJsonMessage);
  }, [lastJsonMessage, onMessage]);

  return { sendMessage, lastMessage, readyState };
}
