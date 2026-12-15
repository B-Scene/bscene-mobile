import {
    isAxiosError,
} from "axios";

import {
    useCallback,
    useEffect,
    useRef,
    useState,
} from "react";

import {
    getLiveChatTicket,
    getLiveChatWebSocketUrl,
} from "@/api/live/live";

import {
    createClientMsgId,
} from "@/shared/utils/createClientMsgId";

import type {
    LiveChatMessage,
    LiveChatServerFrame,
} from "@/types/live/live";

const HEARTBEAT_INTERVAL =
  20_000;

const HEARTBEAT_TIMEOUT =
  30_000;

const MAX_RECONNECT_DELAY =
  30_000;

// 이 시간 이상 끊겨 있으면 화면에 재연결 안내를 띄운다.
const DISCONNECTED_NOTICE_DELAY =
  4_000;

const MAX_CHAT_LENGTH =
  500;

type Timer =
  ReturnType<
    typeof setTimeout
  >;

export type LiveChatSendResult =
  | "sent"
  | "empty"
  | "too-long"
  | "not-connected";

export type LiveChatConnectionStatus =
  | "connecting"
  | "connected"
  | "ended";

export type LiveChatSystemError = {
  code: string;
  message: string;
  clientMsgId:
    | string
    | null;
};

export function useLiveChatSocket({
  liveId,
  enabled,
  onMessage,
  onEnded,
  onError,
}: {
  liveId:
    | number
    | null;

  enabled: boolean;

  onMessage: (
    message: LiveChatMessage,
    clientMsgId:
      | string
      | null,
  ) => void;

  onEnded?: () => void;

  onError?: (
    error: LiveChatSystemError,
  ) => void;
}) {
  const socketRef =
    useRef<WebSocket | null>(
      null,
    );

  const heartbeatRef =
    useRef<Timer | null>(
      null,
    );

  const reconnectRef =
    useRef<Timer | null>(
      null,
    );

  const noticeTimerRef =
    useRef<Timer | null>(
      null,
    );

  const attemptsRef =
    useRef(0);

  const lastPongRef =
  useRef(0);

  // 백그라운드 복귀 등에서 즉시 재연결할 때 호출한다.
  const reconnectNowRef =
    useRef<() => void>(
      () => {},
    );

  const callbacksRef =
    useRef({
      onMessage,
      onEnded,
      onError,
    });

  const [
    isConnected,
    setIsConnected,
  ] = useState(false);

  const [
    isEnded,
    setIsEnded,
  ] = useState(false);

  const [
    isDisconnectedLong,
    setIsDisconnectedLong,
  ] = useState(false);

  const [
    lastError,
    setLastError,
  ] = useState("");

  useEffect(() => {
    callbacksRef.current = {
      onMessage,
      onEnded,
      onError,
    };
  }, [
    onEnded,
    onError,
    onMessage,
  ]);

  const clearNoticeTimer =
    useCallback(() => {
      if (
        noticeTimerRef.current
      ) {
        clearTimeout(
          noticeTimerRef.current,
        );

        noticeTimerRef.current =
          null;
      }
    }, []);

  const clearTimers =
    useCallback(() => {
      if (
        heartbeatRef.current
      ) {
        clearInterval(
          heartbeatRef.current,
        );

        heartbeatRef.current =
          null;
      }

      if (
        reconnectRef.current
      ) {
        clearTimeout(
          reconnectRef.current,
        );

        reconnectRef.current =
          null;
      }

      clearNoticeTimer();
    }, [
      clearNoticeTimer,
    ]);

  useEffect(() => {
    if (
      !enabled ||
      !liveId
    ) {
      return;
    }

    let active = true;
    let liveEnded = false;
    let isConnecting = false;

    // 끊긴 상태가 이어지면 안내를 띄우도록 타이머를 건다.
    const startNoticeTimer =
      () => {
        if (
          noticeTimerRef.current
        ) {
          return;
        }

        noticeTimerRef.current =
          setTimeout(
            () => {
              noticeTimerRef.current =
                null;

              if (
                active &&
                !liveEnded
              ) {
                setIsDisconnectedLong(
                  true,
                );
              }
            },
            DISCONNECTED_NOTICE_DELAY,
          );
      };

    // 라이브가 끝났으면 재연결을 멈춘다.
    const stopForEnded =
      () => {
        liveEnded = true;

        clearTimers();

        setIsDisconnectedLong(
          false,
        );
      };

    const scheduleReconnect =
      () => {
        if (
          !active ||
          liveEnded ||
          reconnectRef.current
        ) {
          return;
        }

        startNoticeTimer();

        const delay =
          Math.min(
            1000 *
              2 **
                attemptsRef.current,
            MAX_RECONNECT_DELAY,
          );

        attemptsRef.current +=
          1;

        reconnectRef.current =
          setTimeout(
            () => {
              reconnectRef.current =
                null;

              void connect();
            },
            delay,
          );
      };

    const connect =
      async () => {
        if (
          !active ||
          liveEnded ||
          isConnecting
        ) {
          return;
        }

        const current =
          socketRef.current;

        if (
          current &&
          (current.readyState ===
            WebSocket.OPEN ||
            current.readyState ===
              WebSocket.CONNECTING)
        ) {
          return;
        }

        isConnecting = true;

        try {
          const ticket =
            await getLiveChatTicket(
              liveId,
            );

          if (
            !active ||
            liveEnded
          ) {
            return;
          }

          const socket =
            new WebSocket(
              getLiveChatWebSocketUrl(
                {
                  liveId,
                  ticket:
                    ticket.ticket,
                },
              ),
              ticket.subprotocol ||
                "live-chat.v1",
            );

          socketRef.current =
            socket;

          socket.onopen =
            () => {
              if (!active) {
                return;
              }

              attemptsRef.current =
                0;

              lastPongRef.current =
                Date.now();

              clearNoticeTimer();

              setIsConnected(
                true,
              );

              setIsDisconnectedLong(
                false,
              );

              setLastError(
                "",
              );

              if (
                heartbeatRef.current
              ) {
                clearInterval(
                  heartbeatRef.current,
                );
              }

              heartbeatRef.current =
                setInterval(
                  () => {
                    if (
                      Date.now() -
                        lastPongRef.current >
                      HEARTBEAT_TIMEOUT
                    ) {
                      socket.close();

                      return;
                    }

                    if (
                      socket.readyState ===
                      WebSocket.OPEN
                    ) {
                      socket.send(
                        JSON.stringify(
                          {
                            type: "ping",
                            data: {},
                            clientMsgId:
                              null,
                          },
                        ),
                      );
                    }
                  },
                  HEARTBEAT_INTERVAL,
                );
            };

          socket.onmessage =
            (event) => {
              try {
                const frame =
                  JSON.parse(
                    String(
                      event.data,
                    ),
                  ) as LiveChatServerFrame;

                if (
                  frame.type ===
                  "live-chat.message"
                ) {
                  callbacksRef.current.onMessage(
                    frame.data,
                    frame.clientMsgId ??
                      null,
                  );

                  return;
                }

                if (
                  frame.type ===
                  "pong"
                ) {
                  lastPongRef.current =
                    Date.now();

                  return;
                }

                if (
                  frame.type ===
                    "system.event" &&
                  frame.data
                    .event ===
                    "live-ended"
                ) {
                  stopForEnded();

                  setIsEnded(
                    true,
                  );

                  callbacksRef.current.onEnded?.();

                  socket.close(1000);

                  return;
                }

                if (
                  frame.type ===
                  "system.error"
                ) {
                  setLastError(
                    frame.data
                      .message,
                  );

                  callbacksRef.current.onError?.(
                    {
                      code:
                        frame.data
                          .code,
                      message:
                        frame.data
                          .message,
                      clientMsgId:
                        frame.clientMsgId ??
                        null,
                    },
                  );
                }
              } catch {
                setLastError(
                  "라이브 채팅 응답을 처리하지 못했어요.",
                );
              }
            };

          socket.onerror =
            () => {
              if (!active) {
                return;
              }

              setLastError(
                "라이브 채팅 연결 오류가 발생했어요.",
              );
            };

          socket.onclose =
            () => {
              // 이미 새 소켓으로 바뀐 뒤 닫힌 옛 소켓은 무시한다.
              if (
                socketRef.current &&
                socketRef.current !==
                  socket
              ) {
                return;
              }

              if (
                socketRef.current ===
                socket
              ) {
                if (
                  heartbeatRef.current
                ) {
                  clearInterval(
                    heartbeatRef.current,
                  );

                  heartbeatRef.current =
                    null;
                }

                socketRef.current =
                  null;
              }

              if (!active) {
                return;
              }

              setIsConnected(
                false,
              );

              scheduleReconnect();
            };
        } catch (error) {
          if (!active) {
            return;
          }

          // 티켓 발급이 404 면 라이브가 사라진 것으로 보고 재연결을 멈춘다.
          if (
            isAxiosError(error) &&
            error.response?.status ===
              404
          ) {
            stopForEnded();

            setLastError(
              "라이브 채팅에 연결할 수 없어요. 라이브가 종료되었을 수 있어요.",
            );

            return;
          }

          setLastError(
            "라이브 채팅 연결에 실패했어요.",
          );

          scheduleReconnect();
        } finally {
          isConnecting = false;
        }
      };

    reconnectNowRef.current =
      () => {
        if (
          !active ||
          liveEnded
        ) {
          return;
        }

        const current =
          socketRef.current;

        if (
          current &&
          current.readyState ===
            WebSocket.OPEN
        ) {
          // 살아 있는지 바로 확인한다. 응답이 없으면 하트비트가 끊고 재연결한다.
          current.send(
            JSON.stringify({
              type: "ping",
              data: {},
              clientMsgId: null,
            }),
          );

          return;
        }

        if (
          reconnectRef.current
        ) {
          clearTimeout(
            reconnectRef.current,
          );

          reconnectRef.current =
            null;
        }

        attemptsRef.current =
          0;

        void connect();
      };

    void connect();

    return () => {
      active = false;

      reconnectNowRef.current =
        () => {};

      clearTimers();

      const socket =
        socketRef.current;

      socketRef.current =
        null;

      socket?.close();
    };
  }, [
    clearNoticeTimer,
    clearTimers,
    enabled,
    liveId,
  ]);

  const reconnectNow =
    useCallback(() => {
      reconnectNowRef.current();
    }, []);

  const sendMessage =
    useCallback(
      (
        content: string,
        clientMsgId:
          string = createClientMsgId(),
      ): LiveChatSendResult => {
        const trimmed =
          content.trim();

        if (!trimmed) {
          return "empty";
        }

        if (
          trimmed.length >
          MAX_CHAT_LENGTH
        ) {
          setLastError(
            "채팅은 최대 500자까지 입력할 수 있어요.",
          );

          return "too-long";
        }

        const socket =
          socketRef.current;

        if (
          !socket ||
          socket.readyState !==
            WebSocket.OPEN
        ) {
          return "not-connected";
        }

        socket.send(
          JSON.stringify({
            type:
              "live-chat.send",

            data: {
              content:
                trimmed,
            },

            clientMsgId,
          }),
        );

        return "sent";
      },
      [],
    );

  const connectionStatus:
    LiveChatConnectionStatus =
    isEnded
      ? "ended"
      : isConnected
        ? "connected"
        : "connecting";

  return {
    isConnected,
    isDisconnectedLong,
    connectionStatus,
    lastError,
    reconnectNow,
    sendMessage,
  };
}
