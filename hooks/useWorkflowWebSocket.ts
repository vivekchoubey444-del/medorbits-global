// =============================================================================
// MEDORBITS GLOBAL
// File: /apps/web/src/hooks/useWorkflowWebSocket.ts
// Version: 1.1.0
//
// Purpose:
//   Manage real-time workflow communication through WebSocket.
//
// Features:
//   - Automatic connection and cleanup.
//   - Exponential reconnection with configurable limits.
//   - Typed incoming and outgoing messages.
//   - Manual connection and disconnection.
//   - Safe JSON parsing and serialization.
//   - Stable callback references.
//   - Stale connection protection.
//   - SSR-safe environment checks.
//
// Requirements:
//   - React
//   - Native browser WebSocket API
// =============================================================================

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import { REALTIME_CONSTANTS } from './constants';

import type {
  ConnectionStatus,
  HookError,
  RealtimeMessage,
} from './types';

// TYPES

export interface WorkflowWebSocketOptions<T = unknown> {
  enabled?: boolean;
  protocols?: string | string[];
  reconnect?: boolean;
  maxReconnectAttempts?: number;
  reconnectInitialDelayMs?: number;
  reconnectMaxDelayMs?: number;
  onOpen?: () => void;
  onMessage?: (message: T) => void;
  onClose?: (event: CloseEvent) => void;
  onError?: (error: HookError) => void;
}

export interface WorkflowWebSocketState<T = unknown> {
  status: ConnectionStatus;
  isConnected: boolean;
  isConnecting: boolean;
  reconnectAttempts: number;
  lastMessage: T | null;
  error: HookError | null;
}

export interface WorkflowWebSocketResult<T = unknown>
  extends WorkflowWebSocketState<T> {
  send: (message: unknown) => boolean;
  connect: () => void;
  disconnect: () => void;
}

// INTERNAL HELPERS

function createHookError(
  message: string,
  code?: string | number,
): HookError {
  return {
    name: 'WorkflowWebSocketError',
    message,
    code,
  };
}

function parseMessage<T>(data: unknown): T {
  if (typeof data !== 'string') {
    return data as T;
  }

  try {
    return JSON.parse(data) as T;
  } catch {
    return data as T;
  }
}

function getReconnectDelay(
  attempts: number,
  initialDelay: number,
  maximumDelay: number,
): number {
  return Math.min(
    initialDelay * 2 ** attempts,
    maximumDelay,
  );
}

// HOOK

export function useWorkflowWebSocket<T = RealtimeMessage>(
  url: string | null,
  options: WorkflowWebSocketOptions<T> = {},
): WorkflowWebSocketResult<T> {
  const {
    enabled = true,
    protocols,
    reconnect = true,
    maxReconnectAttempts = REALTIME_CONSTANTS.MAX_RECONNECT_ATTEMPTS,
    reconnectInitialDelayMs = REALTIME_CONSTANTS.RECONNECT_INITIAL_DELAY_MS,
    reconnectMaxDelayMs = REALTIME_CONSTANTS.RECONNECT_MAX_DELAY_MS,
    onOpen,
    onMessage,
    onClose,
    onError,
  } = options;

  // STATE

  const [state, setState] = useState<WorkflowWebSocketState<T>>({
    status: 'disconnected',
    isConnected: false,
    isConnecting: false,
    reconnectAttempts: 0,
    lastMessage: null,
    error: null,
  });

  // REFERENCES

  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const manuallyDisconnectedRef = useRef(false);
  const mountedRef = useRef(false);

  const callbacksRef = useRef({
    onOpen,
    onMessage,
    onClose,
    onError,
  });

  const configRef = useRef({
    url,
    enabled,
    protocols,
    reconnect,
    maxReconnectAttempts,
    reconnectInitialDelayMs,
    reconnectMaxDelayMs,
  });

  const connectInternalRef = useRef<(resetAttempts: boolean) => void>(
    () => undefined,
  );

  // SYNCHRONIZE REFERENCES

  callbacksRef.current = {
    onOpen,
    onMessage,
    onClose,
    onError,
  };

  configRef.current = {
    url,
    enabled,
    protocols,
    reconnect,
    maxReconnectAttempts,
    reconnectInitialDelayMs,
    reconnectMaxDelayMs,
  };

  // TIMER MANAGEMENT

  const clearReconnectTimer = useCallback(() => {
    if (reconnectTimerRef.current !== null) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }, []);

  // CONNECTION MANAGEMENT

  const connectInternal = useCallback(
    (resetAttempts: boolean) => {
      const config = configRef.current;

      if (!mountedRef.current) {
        return;
      }

      if (!config.enabled || !config.url) {
        setState((previous) => ({
          ...previous,
          status: 'disconnected',
          isConnected: false,
          isConnecting: false,
        }));

        return;
      }

      if (typeof WebSocket === 'undefined') {
        const error = createHookError(
          'WebSocket is not supported in this environment.',
        );

        setState((previous) => ({
          ...previous,
          status: 'error',
          isConnected: false,
          isConnecting: false,
          error,
        }));

        callbacksRef.current.onError?.(error);
        return;
      }

      const existingSocket = socketRef.current;

      if (
        existingSocket &&
        (
          existingSocket.readyState === WebSocket.OPEN ||
          existingSocket.readyState === WebSocket.CONNECTING
        )
      ) {
        return;
      }

      clearReconnectTimer();

      if (resetAttempts) {
        reconnectAttemptsRef.current = 0;
      }

      manuallyDisconnectedRef.current = false;

      setState((previous) => ({
        ...previous,
        status: 'connecting',
        isConnected: false,
        isConnecting: true,
        reconnectAttempts: reconnectAttemptsRef.current,
        error: null,
      }));

      let socket: WebSocket;

      try {
        socket = new WebSocket(config.url, config.protocols);
      } catch (cause) {
        const error = createHookError(
          cause instanceof Error
            ? cause.message
            : 'Unable to initialize WebSocket connection.',
        );

        setState((previous) => ({
          ...previous,
          status: 'error',
          isConnected: false,
          isConnecting: false,
          error,
        }));

        callbacksRef.current.onError?.(error);
        return;
      }

      socketRef.current = socket;

      // OPEN

      socket.onopen = () => {
        if (
          !mountedRef.current ||
          socketRef.current !== socket
        ) {
          return;
        }

        reconnectAttemptsRef.current = 0;

        setState((previous) => ({
          ...previous,
          status: 'connected',
          isConnected: true,
          isConnecting: false,
          reconnectAttempts: 0,
          error: null,
        }));

        callbacksRef.current.onOpen?.();
      };

      // MESSAGE

      socket.onmessage = (event: MessageEvent) => {
        if (
          !mountedRef.current ||
          socketRef.current !== socket
        ) {
          return;
        }

        const message = parseMessage<T>(event.data);

        setState((previous) => ({
          ...previous,
          lastMessage: message,
        }));

        callbacksRef.current.onMessage?.(message);
      };

      // ERROR

      socket.onerror = () => {
        if (
          !mountedRef.current ||
          socketRef.current !== socket
        ) {
          return;
        }

        const error = createHookError(
          'WebSocket connection encountered an error.',
        );

        setState((previous) => ({
          ...previous,
          status: 'error',
          isConnected: false,
          isConnecting: false,
          error,
        }));

        callbacksRef.current.onError?.(error);
      };

      // CLOSE

      socket.onclose = (event: CloseEvent) => {
        if (
          !mountedRef.current ||
          socketRef.current !== socket
        ) {
          return;
        }

        socketRef.current = null;

        const error = event.wasClean
          ? null
          : createHookError(
              `WebSocket closed unexpectedly (${event.code}).`,
              event.code,
            );

        setState((previous) => ({
          ...previous,
          status: 'disconnected',
          isConnected: false,
          isConnecting: false,
          error,
        }));

        callbacksRef.current.onClose?.(event);

        // AUTOMATIC RECONNECTION

        const currentConfig = configRef.current;

        if (
          !currentConfig.enabled ||
          !currentConfig.reconnect ||
          manuallyDisconnectedRef.current ||
          !mountedRef.current
        ) {
          return;
        }

        if (
          reconnectAttemptsRef.current >=
          currentConfig.maxReconnectAttempts
        ) {
          const reconnectError = createHookError(
            'Maximum WebSocket reconnect attempts reached.',
          );

          setState((previous) => ({
            ...previous,
            status: 'error',
            isConnected: false,
            isConnecting: false,
            error: reconnectError,
          }));

          callbacksRef.current.onError?.(reconnectError);
          return;
        }

        const attempts = reconnectAttemptsRef.current;

        const delay = getReconnectDelay(
          attempts,
          currentConfig.reconnectInitialDelayMs,
          currentConfig.reconnectMaxDelayMs,
        );

        reconnectAttemptsRef.current += 1;

        setState((previous) => ({
          ...previous,
          status: 'reconnecting',
          reconnectAttempts: reconnectAttemptsRef.current,
        }));

        reconnectTimerRef.current = setTimeout(() => {
          reconnectTimerRef.current = null;

          if (
            mountedRef.current &&
            !manuallyDisconnectedRef.current
          ) {
            connectInternalRef.current(false);
          }
        }, delay);
      };
    },
    [clearReconnectTimer],
  );

  connectInternalRef.current = connectInternal;

  // MANUAL CONNECTION

  const connect = useCallback(() => {
    connectInternalRef.current(true);
  }, []);

  // SEND MESSAGE

  const send = useCallback((message: unknown): boolean => {
    const socket = socketRef.current;

    if (
      !socket ||
      socket.readyState !== WebSocket.OPEN
    ) {
      return false;
    }

    try {
      const payload =
        typeof message === 'string'
          ? message
          : JSON.stringify(message);

      if (typeof payload !== 'string') {
        throw new Error('Message cannot be serialized.');
      }

      socket.send(payload);
      return true;
    } catch (cause) {
      const error = createHookError(
        cause instanceof Error
          ? cause.message
          : 'Unable to send WebSocket message.',
      );

      setState((previous) => ({
        ...previous,
        error,
      }));

      callbacksRef.current.onError?.(error);
      return false;
    }
  }, []);

  // MANUAL DISCONNECTION

  const disconnect = useCallback(() => {
    manuallyDisconnectedRef.current = true;

    clearReconnectTimer();

    const socket = socketRef.current;
    socketRef.current = null;

    if (socket) {
      socket.onopen = null;
      socket.onmessage = null;
      socket.onerror = null;
      socket.onclose = null;

      if (
        socket.readyState === WebSocket.CONNECTING ||
        socket.readyState === WebSocket.OPEN
      ) {
        socket.close(1000, 'Client disconnected');
      }
    }

    setState((previous) => ({
      ...previous,
      status: 'disconnected',
      isConnected: false,
      isConnecting: false,
    }));
  }, [clearReconnectTimer]);

  // LIFECYCLE

  useEffect(() => {
    mountedRef.current = true;

    if (enabled && url) {
      connectInternalRef.current(true);
    }

    return () => {
      mountedRef.current = false;
      manuallyDisconnectedRef.current = true;

      clearReconnectTimer();

      const socket = socketRef.current;
      socketRef.current = null;

      if (socket) {
        socket.onopen = null;
        socket.onmessage = null;
        socket.onerror = null;
        socket.onclose = null;

        if (
          socket.readyState === WebSocket.CONNECTING ||
          socket.readyState === WebSocket.OPEN
        ) {
          socket.close(1000, 'Component cleanup');
        }
      }
    };
  }, [clearReconnectTimer, enabled, url]);

  // RETURN

  return {
    ...state,
    send,
    connect,
    disconnect,
  };
}