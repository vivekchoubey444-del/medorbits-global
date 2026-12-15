import {
  useCallback,
  useEffect,
  useRef,
  useState
} from "react";

/**
 * MedOrbits Global
 * File: hooks/useWorkflowWebSocket.ts
 *
 * Purpose:
 *   Reliable WebSocket lifecycle management for workflow events.
 *
 * Features:
 *   - Typed workflow messages
 *   - Automatic reconnection with exponential backoff
 *   - Connection-state tracking
 *   - Heartbeat and stale-connection detection
 *   - Message parsing and validation
 *   - Event subscriptions
 *   - Manual connect and disconnect
 *   - Safe React lifecycle cleanup
 *   - Optional authentication protocols
 *   - No external runtime dependencies
 */

export type WorkflowConnectionStatus =
  | "idle"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "disconnected"
  | "error";

export type WorkflowEventType =
  | "workflow.created"
  | "workflow.started"
  | "workflow.updated"
  | "workflow.progress"
  | "workflow.completed"
  | "workflow.failed"
  | "workflow.cancelled"
  | "workflow.paused"
  | "workflow.resumed"
  | "workflow.step.started"
  | "workflow.step.completed"
  | "workflow.step.failed"
  | "workflow.log"
  | "workflow.heartbeat"
  | "workflow.notification"
  | "workflow.error"
  | "connection.ack"
  | "connection.pong"
  | "system.message"
  | "system.error";

export interface WorkflowWebSocketMessage<T = unknown> {
  id?: string;
  type: WorkflowEventType | string;
  workflowId?: string;
  executionId?: string;
  timestamp?: string;
  sequence?: number;
  payload?: T;
  data?: T;
  message?: string;
  correlationId?: string;
}

export interface WorkflowWebSocketError {
  message: string;
  code?: string | number;
  timestamp: string;
  cause?: unknown;
}

export interface WorkflowWebSocketOptions {
  url: string | null;

  enabled?: boolean;

  protocols?: string | string[];

  autoConnect?: boolean;

  reconnect?: boolean;

  maxReconnectAttempts?: number;

  reconnectBaseDelay?: number;

  reconnectMaxDelay?: number;

  reconnectJitter?: boolean;

  heartbeatInterval?: number;

  heartbeatTimeout?: number;

  connectionTimeout?: number;

  staleConnectionTimeout?: number;

  debug?: boolean;

  /**
   * Optional callback for incoming messages.
   */
  onMessage?: (
    message: WorkflowWebSocketMessage
  ) => void;

  /**
   * Optional callback when the socket connects.
   */
  onOpen?: () => void;

  /**
   * Optional callback when the socket closes.
   */
  onClose?: (event: CloseEvent) => void;

  /**
   * Optional callback when the socket reports an error.
   */
  onError?: (error: WorkflowWebSocketError) => void;

  /**
   * Optional callback when the connection status changes.
   */
  onStatusChange?: (
    status: WorkflowConnectionStatus
  ) => void;

  /**
   * Optional callback when reconnection begins.
   */
  onReconnect?: (attempt: number) => void;
}

export interface WorkflowWebSocketResult {
  status: WorkflowConnectionStatus;

  connected: boolean;

  connecting: boolean;

  reconnecting: boolean;

  error: WorkflowWebSocketError | null;

  reconnectAttempts: number;

  lastMessage: WorkflowWebSocketMessage | null;

  lastMessageAt: string | null;

  lastHeartbeatAt: string | null;

  connect: () => void;

  disconnect: (
    code?: number,
    reason?: string
  ) => void;

  send: <T = unknown>(
    message: WorkflowWebSocketMessage<T>
  ) => boolean;

  sendRaw: (data: string) => boolean;

  subscribe: (
    eventType: string,
    listener: (
      message: WorkflowWebSocketMessage
    ) => void
  ) => () => void;
}

const DEFAULT_RECONNECT_BASE_DELAY = 1000;

const DEFAULT_RECONNECT_MAX_DELAY = 30000;

const DEFAULT_MAX_RECONNECT_ATTEMPTS = 10;

const DEFAULT_HEARTBEAT_INTERVAL = 25000;

const DEFAULT_HEARTBEAT_TIMEOUT = 10000;

const DEFAULT_CONNECTION_TIMEOUT = 15000;

const DEFAULT_STALE_CONNECTION_TIMEOUT = 60000;

const DEFAULT_CLOSE_CODE = 1000;

const MAX_CLOSE_REASON_LENGTH = 123;

function now(): string {
  return new Date().toISOString();
}

function isBrowserWebSocketAvailable(): boolean {
  return (
    typeof WebSocket !== "undefined"
  );
}

function isValidWebSocketUrl(
  url: string
): boolean {
  try {
    const parsed = new URL(url);

    return (
      parsed.protocol === "ws:" ||
      parsed.protocol === "wss:"
    );
  } catch {
    return false;
  }
}

function createError(
  message: string,
  code?: string | number,
  cause?: unknown
): WorkflowWebSocketError {
  return {
    message,
    code,
    timestamp: now(),
    cause
  };
}

function normalizeMessage(
  input: unknown
): WorkflowWebSocketMessage | null {
  if (
    typeof input !== "object" ||
    input === null ||
    Array.isArray(input)
  ) {
    return null;
  }

  const candidate =
    input as Record<string, unknown>;

  if (
    typeof candidate.type !== "string" ||
    candidate.type.trim().length === 0
  ) {
    return null;
  }

  return candidate as WorkflowWebSocketMessage;
}

function calculateReconnectDelay(
  attempt: number,
  baseDelay: number,
  maximumDelay: number,
  jitter: boolean
): number {
  const exponent = Math.min(
    Math.max(attempt - 1, 0),
    20
  );

  const exponentialDelay = Math.min(
    baseDelay * 2 ** exponent,
    maximumDelay
  );

  if (!jitter) {
    return exponentialDelay;
  }

  const randomFactor =
    0.8 + Math.random() * 0.4;

  return Math.min(
    Math.round(
      exponentialDelay * randomFactor
    ),
    maximumDelay
  );
}

function isValidCloseCode(
  code: number
): boolean {
  return (
    code === 1000 ||
    (code >= 3000 && code <= 4999)
  );
}

export function useWorkflowWebSocket(
  options: WorkflowWebSocketOptions
): WorkflowWebSocketResult {
  const {
    url,
    enabled = true,
    protocols,
    autoConnect = true,
    reconnect = true,
    maxReconnectAttempts =
      DEFAULT_MAX_RECONNECT_ATTEMPTS,
    reconnectBaseDelay =
      DEFAULT_RECONNECT_BASE_DELAY,
    reconnectMaxDelay =
      DEFAULT_RECONNECT_MAX_DELAY,
    reconnectJitter = true,
    heartbeatInterval =
      DEFAULT_HEARTBEAT_INTERVAL,
    heartbeatTimeout =
      DEFAULT_HEARTBEAT_TIMEOUT,
    connectionTimeout =
      DEFAULT_CONNECTION_TIMEOUT,
    staleConnectionTimeout =
      DEFAULT_STALE_CONNECTION_TIMEOUT,
    debug = false,
    onMessage,
    onOpen,
    onClose,
    onError,
    onStatusChange,
    onReconnect
  } = options;

  const [status, setStatus] =
    useState<WorkflowConnectionStatus>(
      "idle"
    );

  const [error, setError] =
    useState<WorkflowWebSocketError | null>(
      null
    );

  const [reconnectAttempts, setReconnectAttempts] =
    useState(0);

  const [lastMessage, setLastMessage] =
    useState<WorkflowWebSocketMessage | null>(
      null
    );

  const [lastMessageAt, setLastMessageAt] =
    useState<string | null>(null);

  const [lastHeartbeatAt, setLastHeartbeatAt] =
    useState<string | null>(null);

  const socketRef =
    useRef<WebSocket | null>(null);

  const mountedRef = useRef(false);

  const intentionalDisconnectRef =
    useRef(false);

  const shouldReconnectRef =
    useRef(false);

  const reconnectTimerRef =
    useRef<ReturnType<typeof setTimeout> | null>(
      null
    );

  const connectionTimerRef =
    useRef<ReturnType<typeof setTimeout> | null>(
      null
    );

  const heartbeatTimerRef =
    useRef<ReturnType<typeof setInterval> | null>(
      null
    );

  const heartbeatTimeoutRef =
    useRef<ReturnType<typeof setTimeout> | null>(
      null
    );

  const staleConnectionTimerRef =
    useRef<ReturnType<typeof setTimeout> | null>(
      null
    );

  const reconnectAttemptsRef = useRef(0);

  const connectionGenerationRef = useRef(0);

  const lastActivityRef = useRef<number>(
    Date.now()
  );

  const lastHeartbeatRef = useRef<number>(
    Date.now()
  );

  const awaitingPongRef = useRef(false);

  const subscribersRef = useRef<
    Map<
      string,
      Set<
        (
          message: WorkflowWebSocketMessage
        ) => void
      >
    >
  >(new Map());

  const callbacksRef = useRef({
    onMessage,
    onOpen,
    onClose,
    onError,
    onStatusChange,
    onReconnect
  });

  const configRef = useRef({
    url,
    enabled,
    protocols,
    reconnect,
    maxReconnectAttempts,
    reconnectBaseDelay,
    reconnectMaxDelay,
    reconnectJitter,
    heartbeatInterval,
    heartbeatTimeout,
    connectionTimeout,
    staleConnectionTimeout,
    debug
  });

  useEffect(() => {
    callbacksRef.current = {
      onMessage,
      onOpen,
      onClose,
      onError,
      onStatusChange,
      onReconnect
    };
  }, [
    onMessage,
    onOpen,
    onClose,
    onError,
    onStatusChange,
    onReconnect
  ]);

  useEffect(() => {
    configRef.current = {
      url,
      enabled,
      protocols,
      reconnect,
      maxReconnectAttempts,
      reconnectBaseDelay,
      reconnectMaxDelay,
      reconnectJitter,
      heartbeatInterval,
      heartbeatTimeout,
      connectionTimeout,
      staleConnectionTimeout,
      debug
    };
  }, [
    url,
    enabled,
    protocols,
    reconnect,
    maxReconnectAttempts,
    reconnectBaseDelay,
    reconnectMaxDelay,
    reconnectJitter,
    heartbeatInterval,
    heartbeatTimeout,
    connectionTimeout,
    staleConnectionTimeout,
    debug
  ]);

  const log = useCallback(
    (...args: unknown[]) => {
      if (configRef.current.debug) {
        console.debug(
          "[MedOrbits Workflow WebSocket]",
          ...args
        );
      }
    },
    []
  );

  const clearTimer = useCallback(
    (
      timerRef: React.MutableRefObject<
        ReturnType<typeof setTimeout> | null
      >
    ) => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    },
    []
  );

  const clearIntervalTimer = useCallback(
    (
      timerRef: React.MutableRefObject<
        ReturnType<typeof setInterval> | null
      >
    ) => {
      if (timerRef.current !== null) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    },
    []
  );

  const clearAllTimers = useCallback(() => {
    clearTimer(reconnectTimerRef);
    clearTimer(connectionTimerRef);
    clearTimer(heartbeatTimeoutRef);
    clearTimer(staleConnectionTimerRef);

    clearIntervalTimer(heartbeatTimerRef);

    awaitingPongRef.current = false;
  }, [
    clearTimer,
    clearIntervalTimer
  ]);

  const updateStatus = useCallback(
    (nextStatus: WorkflowConnectionStatus) => {
      if (!mountedRef.current) {
        return;
      }

      setStatus((previousStatus) => {
        if (previousStatus !== nextStatus) {
          callbacksRef.current.onStatusChange?.(
            nextStatus
          );
        }

        return nextStatus;
      });
    },
    []
  );

  const reportError = useCallback(
    (nextError: WorkflowWebSocketError) => {
      if (!mountedRef.current) {
        return;
      }

      setError(nextError);

      callbacksRef.current.onError?.(
        nextError
      );

      log("Error:", nextError.message);
    },
    [log]
  );

  const notifySubscribers = useCallback(
    (
      message: WorkflowWebSocketMessage
    ) => {
      const listeners =
        subscribersRef.current.get(
          message.type
        );

      listeners?.forEach((listener) => {
        try {
          listener(message);
        } catch (cause) {
          reportError(
            createError(
              "Workflow event subscriber failed.",
              "SUBSCRIBER_ERROR",
              cause
            )
          );
        }
      });

      const wildcardListeners =
        subscribersRef.current.get("*");

      wildcardListeners?.forEach((listener) => {
        try {
          listener(message);
        } catch (cause) {
          reportError(
            createError(
              "Workflow wildcard subscriber failed.",
              "SUBSCRIBER_ERROR",
              cause
            )
          );
        }
      });
    },
    [reportError]
  );

  const sendRaw = useCallback(
    (data: string): boolean => {
      const socket = socketRef.current;

      if (
        !socket ||
        socket.readyState !== WebSocket.OPEN
      ) {
        return false;
      }

      try {
        socket.send(data);

        lastActivityRef.current =
          Date.now();

        return true;
      } catch (cause) {
        reportError(
          createError(
            "Unable to send WebSocket data.",
            "SEND_FAILED",
            cause
          )
        );

        return false;
      }
    },
    [reportError]
  );

  const send = useCallback(
    <T,>(
      message: WorkflowWebSocketMessage<T>
    ): boolean => {
      if (
        !message ||
        typeof message.type !== "string" ||
        message.type.trim().length === 0
      ) {
        reportError(
          createError(
            "Invalid workflow message.",
            "INVALID_MESSAGE"
          )
        );

        return false;
      }

      try {
        return sendRaw(
          JSON.stringify({
            ...message,
            timestamp:
              message.timestamp ?? now()
          })
        );
      } catch (cause) {
        reportError(
          createError(
            "Unable to serialize workflow message.",
            "SERIALIZATION_FAILED",
            cause
          )
        );

        return false;
      }
    },
    [sendRaw, reportError]
  );

  const stopHeartbeat = useCallback(() => {
    clearIntervalTimer(heartbeatTimerRef);
    clearTimer(heartbeatTimeoutRef);
    clearTimer(staleConnectionTimerRef);

    awaitingPongRef.current = false;
  }, [
    clearIntervalTimer,
    clearTimer
  ]);

  const startHeartbeat = useCallback(() => {
    stopHeartbeat();

    const config = configRef.current;

    if (
      config.heartbeatInterval <= 0
    ) {
      return;
    }

    heartbeatTimerRef.current =
      setInterval(() => {
        const socket = socketRef.current;

        if (
          !socket ||
          socket.readyState !== WebSocket.OPEN
        ) {
          return;
        }

        if (awaitingPongRef.current) {
          log(
            "Heartbeat acknowledgement timed out."
          );

          try {
            socket.close(
              4000,
              "Heartbeat timeout"
            );
          } catch {
            socketRef.current = null;
          }

          return;
        }

        awaitingPongRef.current = true;

        const heartbeatSent = send({
          type: "workflow.heartbeat",
          timestamp: now(),
          payload: {
            direction: "client_to_server"
          }
        });

        if (!heartbeatSent) {
          awaitingPongRef.current = false;
          return;
        }

        heartbeatTimeoutRef.current =
          setTimeout(() => {
            if (
              awaitingPongRef.current &&
              socketRef.current === socket
            ) {
              log(
                "Heartbeat response was not received."
              );

              try {
                socket.close(
                  4000,
                  "Heartbeat response timeout"
                );
              } catch {
                socketRef.current = null;
              }
            }
          }, config.heartbeatTimeout);
      }, config.heartbeatInterval);
  }, [
    log,
    send,
    stopHeartbeat
  ]);

  const scheduleReconnect = useCallback(() => {
    const config = configRef.current;

    if (
      !mountedRef.current ||
      !shouldReconnectRef.current ||
      intentionalDisconnectRef.current ||
      !config.enabled ||
      !config.reconnect
    ) {
      return;
    }

    if (
      reconnectAttemptsRef.current >=
      config.maxReconnectAttempts
    ) {
      updateStatus("error");

      reportError(
        createError(
          "Maximum WebSocket reconnection attempts reached.",
          "MAX_RECONNECT_ATTEMPTS"
        )
      );

      return;
    }

    const nextAttempt =
      reconnectAttemptsRef.current + 1;

    reconnectAttemptsRef.current =
      nextAttempt;

    if (mountedRef.current) {
      setReconnectAttempts(nextAttempt);
    }

    const delay = calculateReconnectDelay(
      nextAttempt,
      config.reconnectBaseDelay,
      config.reconnectMaxDelay,
      config.reconnectJitter
    );

    updateStatus("reconnecting");

    callbacksRef.current.onReconnect?.(
      nextAttempt
    );

    log(
      `Reconnecting in ${delay}ms. Attempt ${nextAttempt}.`
    );

    clearTimer(reconnectTimerRef);

    reconnectTimerRef.current =
      setTimeout(() => {
        reconnectTimerRef.current = null;

        if (
          mountedRef.current &&
          shouldReconnectRef.current &&
          !intentionalDisconnectRef.current
        ) {
          connectRef.current();
        }
      }, delay);
  }, [
    clearTimer,
    log,
    reportError,
    updateStatus
  ]);

  const handleIncomingMessage = useCallback(
    (event: MessageEvent) => {
      lastActivityRef.current =
        Date.now();

      clearTimer(staleConnectionTimerRef);

      let parsed: unknown;

      try {
        if (
          typeof event.data !== "string"
        ) {
          reportError(
            createError(
              "Unsupported WebSocket message format.",
              "UNSUPPORTED_MESSAGE_FORMAT"
            )
          );

          return;
        }

        parsed = JSON.parse(event.data);
      } catch (cause) {
        reportError(
          createError(
            "Received malformed JSON from WebSocket server.",
            "INVALID_JSON",
            cause
          )
        );

        return;
      }

      const message =
        normalizeMessage(parsed);

      if (!message) {
        reportError(
          createError(
            "Received an invalid workflow message.",
            "INVALID_MESSAGE_SCHEMA"
          )
        );

        return;
      }

      if (
        message.type === "connection.pong" ||
        message.type === "workflow.heartbeat"
      ) {
        awaitingPongRef.current = false;

        lastHeartbeatRef.current =
          Date.now();

        setLastHeartbeatAt(now());

        clearTimer(heartbeatTimeoutRef);
      }

      setLastMessage(message);
      setLastMessageAt(now());

      callbacksRef.current.onMessage?.(
        message
      );

      notifySubscribers(message);

      if (
        message.type === "workflow.error" ||
        message.type === "system.error"
      ) {
        reportError(
          createError(
            message.message ??
              "Workflow server reported an error.",
            "SERVER_ERROR",
            message.payload ?? message.data
          )
        );
      }

      log(
        "Incoming message:",
        message.type
      );

      const staleTimeout =
        configRef.current.staleConnectionTimeout;

      if (staleTimeout > 0) {
        staleConnectionTimerRef.current =
          setTimeout(() => {
            const socket = socketRef.current;

            if (
              socket &&
              socket.readyState === WebSocket.OPEN &&
              Date.now() -
                lastActivityRef.current >=
                staleTimeout
            ) {
              log(
                "WebSocket connection became stale."
              );

              try {
                socket.close(
                  4001,
                  "Stale connection"
                );
              } catch {
                socketRef.current = null;
              }
            }
          }, staleTimeout);
      }
    },
    [
      clearTimer,
      log,
      notifySubscribers,
      reportError
    ]
  );

  const connectRef = useRef<() => void>(
    () => undefined
  );

  const connect = useCallback(() => {
    const config = configRef.current;

    if (
      !mountedRef.current ||
      !config.enabled
    ) {
      return;
    }

    if (!config.url) {
      updateStatus("idle");

      reportError(
        createError(
          "WebSocket URL is not configured.",
          "MISSING_WEBSOCKET_URL"
        )
      );

      return;
    }

    if (!isValidWebSocketUrl(config.url)) {
      updateStatus("error");

      reportError(
        createError(
          "Invalid WebSocket URL. Expected ws:// or wss://.",
          "INVALID_WEBSOCKET_URL"
        )
      );

      return;
    }

    if (!isBrowserWebSocketAvailable()) {
      updateStatus("error");

      reportError(
        createError(
          "WebSocket is not supported in this environment.",
          "WEBSOCKET_UNAVAILABLE"
        )
      );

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

    intentionalDisconnectRef.current = false;

    shouldReconnectRef.current = true;

    clearAllTimers();

    const generation =
      ++connectionGenerationRef.current;

    updateStatus(
      reconnectAttemptsRef.current > 0
        ? "reconnecting"
        : "connecting"
    );

    setError(null);

    let socket: WebSocket;

    try {
      socket = new WebSocket(
        config.url,
        config.protocols
      );
    } catch (cause) {
      updateStatus("error");

      reportError(
        createError(
          "Unable to initialize WebSocket connection.",
          "CONNECTION_INITIALIZATION_FAILED",
          cause
        )
      );

      scheduleReconnect();

      return;
    }

    socketRef.current = socket;

    connectionTimerRef.current =
      setTimeout(() => {
        if (
          socketRef.current === socket &&
          socket.readyState === WebSocket.CONNECTING
        ) {
          log(
            "WebSocket connection timed out."
          );

          reportError(
            createError(
              "WebSocket connection timed out.",
              "CONNECTION_TIMEOUT"
            )
          );

          try {
            socket.close(
              4000,
              "Connection timeout"
            );
          } catch {
            socketRef.current = null;
          }
        }
      }, config.connectionTimeout);

    socket.onopen = () => {
      if (
        !mountedRef.current ||
        generation !==
          connectionGenerationRef.current
      ) {
        socket.close(
          DEFAULT_CLOSE_CODE,
          "Stale connection"
        );

        return;
      }

      clearTimer(connectionTimerRef);

      clearTimer(reconnectTimerRef);

      reconnectAttemptsRef.current = 0;

      setReconnectAttempts(0);

      setError(null);

      lastActivityRef.current =
        Date.now();

      lastHeartbeatRef.current =
        Date.now();

      updateStatus("connected");

      startHeartbeat();

      callbacksRef.current.onOpen?.();

      log("WebSocket connected.");
    };

    socket.onmessage =
      handleIncomingMessage;

    socket.onerror = () => {
      if (
        generation !==
        connectionGenerationRef.current
      ) {
        return;
      }

      reportError(
        createError(
          "WebSocket transport error.",
          "WEBSOCKET_TRANSPORT_ERROR"
        )
      );
    };

    socket.onclose = (event) => {
      if (
        generation !==
        connectionGenerationRef.current
      ) {
        return;
      }

      clearAllTimers();

      if (socketRef.current === socket) {
        socketRef.current = null;
      }

      callbacksRef.current.onClose?.(
        event
      );

      log(
        "WebSocket closed:",
        event.code,
        event.reason
      );

      if (
        !mountedRef.current ||
        intentionalDisconnectRef.current ||
        !shouldReconnectRef.current
      ) {
        updateStatus("disconnected");

        return;
      }

      if (
        !event.wasClean &&
        event.code !== 1000
      ) {
        reportError(
          createError(
            event.reason ||
              "WebSocket connection closed unexpectedly.",
            event.code
          )
        );
      }

      scheduleReconnect();
    };
  }, [
    clearAllTimers,
    clearTimer,
    handleIncomingMessage,
    log,
    reportError,
    scheduleReconnect,
    startHeartbeat,
    updateStatus
  ]);

  useEffect(() => {
    connectRef.current = connect;
  }, [connect]);

  const disconnect = useCallback(
    (
      code = DEFAULT_CLOSE_CODE,
      reason = "Client disconnected"
    ) => {
      intentionalDisconnectRef.current = true;

      shouldReconnectRef.current = false;

      clearAllTimers();

      clearTimer(reconnectTimerRef);

      connectionGenerationRef.current += 1;

      const socket = socketRef.current;

      socketRef.current = null;

      if (socket) {
        try {
          if (socket.readyState === WebSocket.OPEN ||
              socket.readyState === WebSocket.CONNECTING) {
            const safeCode =
              isValidCloseCode(code)
                ? code
                : DEFAULT_CLOSE_CODE;

            socket.close(
              safeCode,
              reason.slice(
                0,
                MAX_CLOSE_REASON_LENGTH
              )
            );
          }
        } catch (cause) {
          reportError(
            createError(
              "Error while closing WebSocket.",
              "DISCONNECT_FAILED",
              cause
            )
          );
        }
      }

      reconnectAttemptsRef.current = 0;

      if (mountedRef.current) {
        setReconnectAttempts(0);
      }

      updateStatus("disconnected");

      log("WebSocket manually disconnected.");
    },
    [
      clearAllTimers,
      clearTimer,
      log,
      reportError,
      updateStatus
    ]
  );

  const subscribe = useCallback(
    (
      eventType: string,
      listener: (
        message: WorkflowWebSocketMessage
      ) => void
    ): (() => void) => {
      if (
        !eventType.trim() ||
        typeof listener !== "function"
      ) {
        return () => undefined;
      }

      let listeners =
        subscribersRef.current.get(eventType);

      if (!listeners) {
        listeners = new Set();

        subscribersRef.current.set(
          eventType,
          listeners
        );
      }

      listeners.add(listener);

      return () => {
        const currentListeners =
          subscribersRef.current.get(
            eventType
          );

        currentListeners?.delete(listener);

        if (
          currentListeners &&
          currentListeners.size === 0
        ) {
          subscribersRef.current.delete(
            eventType
          );
        }
      };
    },
    []
  );

  useEffect(() => {
    mountedRef.current = true;

    intentionalDisconnectRef.current = false;

    shouldReconnectRef.current = true;

    if (
      enabled &&
      autoConnect &&
      url
    ) {
      connectRef.current();
    }

    return () => {
      mountedRef.current = false;

      intentionalDisconnectRef.current = true;

      shouldReconnectRef.current = false;

      connectionGenerationRef.current += 1;

      clearAllTimers();

      clearTimer(reconnectTimerRef);

      const socket = socketRef.current;

      socketRef.current = null;

      if (socket) {
        socket.onopen = null;
        socket.onmessage = null;
        socket.onerror = null;
        socket.onclose = null;

        try {
          if (
            socket.readyState === WebSocket.OPEN ||
            socket.readyState === WebSocket.CONNECTING
          ) {
            socket.close(
              DEFAULT_CLOSE_CODE,
              "React component unmounted"
            );
          }
        } catch {
          // Cleanup must not throw during unmount.
        }
      }

      subscribersRef.current.clear();
    };
  }, [
    enabled,
    autoConnect,
    url,
    clearAllTimers,
    clearTimer
  ]);

  const connected =
    status === "connected";

  const connecting =
    status === "connecting";

  const reconnecting =
    status === "reconnecting";

  return {
    status,
    connected,
    connecting,
    reconnecting,
    error,
    reconnectAttempts,
    lastMessage,
    lastMessageAt,
    lastHeartbeatAt,
    connect,
    disconnect,
    send,
    sendRaw,
    subscribe
  };
}

export default useWorkflowWebSocket;
