import type { RTCPeerConnection as RTCPeerConnectionType } from "react-native-webrtc";
import { NativeModules } from "react-native";

import { resolveLiveMediaUrl } from "@/api/live/live";
import { logLiveDiagnostic } from "@/shared/utils/liveDiagnostics";
import {
  createLiveMediaAuthorization,
  sanitizeMediaUrlForLog,
} from "@/shared/utils/liveMediaAuth";
import { secureTokenStorage } from "@/shared/utils/secureTokenStorage";

type WebRtcModule = typeof import("react-native-webrtc");

const WEB_RTC_UNSUPPORTED_MESSAGE =
  "Live 송출 및 공동 진행은 Expo Go에서 지원되지 않아요. Development Build에서 테스트해 주세요.";

let webRtcModulePromise: Promise<WebRtcModule> | null = null;

const loadWebRtcModule = async (): Promise<WebRtcModule> => {
  // 네이티브 모듈 없이 import하면 Metro가 catch 전에 fatal error로 보고한다.
  if (!NativeModules.WebRTCModule) {
    throw new Error(WEB_RTC_UNSUPPORTED_MESSAGE);
  }

  if (!webRtcModulePromise) {
    webRtcModulePromise = import("react-native-webrtc")
      .then((module) => {
        module.registerGlobals();

        return module;
      })
      .catch((error) => {
        webRtcModulePromise = null;

        throw error;
      });
  }

  try {
    return await webRtcModulePromise;
  } catch {
    throw new Error(WEB_RTC_UNSUPPORTED_MESSAGE);
  }
};

/** 실패 구간을 구분하기 위한 단계 코드. 화면 안내 문구에 함께 노출해 QA 시 구간을 특정한다. */
export type LiveRtcStage =
  | "mic"
  | "offer"
  | "signaling"
  | "ice";

export class LiveRtcError extends Error {
  stage: LiveRtcStage;

  status?: number;

  constructor(
    stage: LiveRtcStage,
    message: string,
    status?: number,
  ) {
    super(message);
    this.name = "LiveRtcError";
    this.stage = stage;
    this.status = status;
  }
}

const getRtcAuthorization = async () => {
  const token = await secureTokenStorage.getAccessToken();

  if (!token) {
    throw new LiveRtcError("signaling", "로그인이 필요합니다.");
  }

  return createLiveMediaAuthorization(token);
};

const waitForIceGatheringComplete = (peer: RTCPeerConnectionType) => {
  return new Promise<void>((resolve) => {
    if (peer.iceGatheringState === "complete") {
      resolve();

      return;
    }

    const timeout = setTimeout(() => {
      resolve();
    }, 3000);

    peer.onicegatheringstatechange = () => {
      if (peer.iceGatheringState === "complete") {
        clearTimeout(timeout);

        resolve();
      }
    };
  });
};

const ICE_CONNECT_TIMEOUT_MS = 10_000;

// SDP 교환만으로는 실제 미디어 경로가 열렸는지 알 수 없어 ICE/DTLS 연결 완료까지 기다린다.
const waitForPeerConnected = (peer: RTCPeerConnectionType) =>
  new Promise<void>((resolve, reject) => {
    if (peer.connectionState === "connected") {
      resolve();

      return;
    }

    const cleanup = () => {
      clearTimeout(timeout);
      peer.onconnectionstatechange = null;
    };

    const timeout = setTimeout(() => {
      cleanup();
      reject(
        new LiveRtcError(
          "ice",
          `미디어 서버와 오디오 연결(ICE)이 완료되지 않았어요. (상태: ${peer.connectionState}/${peer.iceConnectionState})`,
        ),
      );
    }, ICE_CONNECT_TIMEOUT_MS);

    peer.onconnectionstatechange = () => {
      if (peer.connectionState === "connected") {
        cleanup();
        resolve();
      } else if (peer.connectionState === "failed") {
        cleanup();
        reject(
          new LiveRtcError(
            "ice",
            "미디어 서버와 오디오 연결(ICE)에 실패했어요.",
          ),
        );
      }
    };
  });

// WHIP Location 은 nginx 가 /rtc/... 로 바꿔 준다. 그 외 상대 경로면 송출 URL 의 origin 기준으로 해석한다.
const resolveSessionUrl = (
  location: string | null,
  requestUrl: string,
) => {
  if (!location) {
    return null;
  }

  if (/^https?:\/\//i.test(location) || location.startsWith("/rtc/")) {
    return resolveLiveMediaUrl(location);
  }

  const origin = requestUrl.match(/^https?:\/\/[^/]+/i)?.[0];

  return origin && location.startsWith("/")
    ? `${origin}${location}`
    : resolveLiveMediaUrl(location);
};

const createRtcSession = async ({
  kind,
  url,
  sdpOffer,
}: {
  kind: "WHIP" | "WHEP";
  url: string;
  sdpOffer: string;
}) => {
  const authorization = await getRtcAuthorization();
  const requestUrl = resolveLiveMediaUrl(url);

  let response: Response;

  try {
    response = await fetch(requestUrl, {
      method: "POST",

      headers: {
        Authorization: authorization,

        "Content-Type": "application/sdp",

        Accept: "application/sdp",
      },

      body: sdpOffer,
    });
  } catch {
    logLiveDiagnostic("rtc.signaling.network", {
      kind,
      url: sanitizeMediaUrlForLog(requestUrl),
    });

    throw new LiveRtcError(
      "signaling",
      `${kind} 서버에 연결하지 못했어요. 네트워크를 확인해 주세요.`,
    );
  }

  logLiveDiagnostic("rtc.signaling.response", {
    kind,
    status: response.status,
    url: sanitizeMediaUrlForLog(requestUrl),
  });

  if (!response.ok) {
    const reason =
      response.status === 401
        ? "인증 실패"
        : response.status === 403
          ? "송출 권한 없음 또는 방송 상태 아님"
          : response.status === 404
            ? "송출 경로 없음"
            : "서버 오류";

    throw new LiveRtcError(
      "signaling",
      `${kind} 연결에 실패했어요. (${response.status} ${reason})`,
      response.status,
    );
  }

  const sdpAnswer = await response.text();

  const sessionUrl = resolveSessionUrl(
    response.headers.get("Location") ?? response.headers.get("location"),
    requestUrl,
  );

  if (!sessionUrl) {
    // 세션 정리(DELETE)를 못 할 뿐 송출 자체는 가능하므로 진단 로그만 남긴다.
    logLiveDiagnostic("rtc.signaling.no-location", { kind });
  }

  return {
    sdpAnswer,
    sessionUrl,
    authorization,
  };
};

const deleteRtcSession = async (
  sessionUrl: string | null,
  authorization: string,
) => {
  if (!sessionUrl) {
    return;
  }

  try {
    await fetch(sessionUrl, {
      method: "DELETE",

      headers: {
        Authorization: authorization,
      },
    });
  } catch {
    // RTC 서버 세션 정리는 best effort로 처리한다.
  }
};

const DISCONNECT_GRACE_MS = 3000;

export type LiveRtcOptions = {
  onConnectionLost?: () => void;
};

const watchConnection = (
  peer: RTCPeerConnectionType,
  onConnectionLost?: () => void,
) => {
  let disposed = false;

  let disconnectTimer: ReturnType<typeof setTimeout> | null = null;

  const clearDisconnectTimer = () => {
    if (disconnectTimer) {
      clearTimeout(disconnectTimer);

      disconnectTimer = null;
    }
  };

  const notifyLost = () => {
    if (disposed) {
      return;
    }

    disposed = true;

    clearDisconnectTimer();

    logLiveDiagnostic("rtc.connection.lost", {
      connectionState: peer.connectionState,
      iceConnectionState: peer.iceConnectionState,
    });

    onConnectionLost?.();
  };

  const handleStateChange = () => {
    if (disposed) {
      return;
    }

    const state = peer.connectionState;

    if (state === "connected") {
      clearDisconnectTimer();

      return;
    }

    if (state === "failed") {
      notifyLost();

      return;
    }

    if (state === "disconnected" && !disconnectTimer) {
      disconnectTimer = setTimeout(() => {
        disconnectTimer = null;

        if (peer.connectionState === "disconnected") {
          notifyLost();
        }
      }, DISCONNECT_GRACE_MS);
    }
  };

  peer.onconnectionstatechange = handleStateChange;

  return () => {
    disposed = true;

    clearDisconnectTimer();

    peer.onconnectionstatechange = null;
  };
};

/** 송출 진단값. 서버로 실제 오디오 패킷이 나가는지, 마이크 입력이 있는지 확인한다. */
export type LiveRtcSendStats = {
  connectionState: string;
  iceConnectionState: string;
  trackEnabled: boolean | null;
  packetsSent: number | null;
  bytesSent: number | null;
  /** 마이크 입력 누적 에너지. 값이 계속 0 이면 마이크 입력이 들어오지 않는 상태다. */
  totalAudioEnergy: number | null;
  audioLevel: number | null;
};

type StatsEntry = Record<string, unknown> & { type?: string; kind?: string };

const toNumber = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

const collectSendStats = async (
  peer: RTCPeerConnectionType,
  trackEnabled: boolean | null,
): Promise<LiveRtcSendStats> => {
  const result: LiveRtcSendStats = {
    connectionState: String(peer.connectionState),
    iceConnectionState: String(peer.iceConnectionState),
    trackEnabled,
    packetsSent: null,
    bytesSent: null,
    totalAudioEnergy: null,
    audioLevel: null,
  };

  try {
    const report = (await peer.getStats()) as unknown as {
      forEach: (callback: (entry: StatsEntry) => void) => void;
    };

    report.forEach((entry) => {
      if (entry.type === "outbound-rtp" && entry.kind === "audio") {
        result.packetsSent = toNumber(entry.packetsSent);
        result.bytesSent = toNumber(entry.bytesSent);
      }

      if (entry.type === "media-source" && entry.kind === "audio") {
        result.totalAudioEnergy = toNumber(entry.totalAudioEnergy);
        result.audioLevel = toNumber(entry.audioLevel);
      }
    });
  } catch {
    // 통계를 못 얻어도 송출에는 영향이 없다.
  }

  return result;
};

export type LiveRtcHandle = {
  peerConnection: RTCPeerConnectionType;

  close: () => Promise<void>;

  setMicEnabled: (enabled: boolean) => void;

  setPlaybackEnabled: (enabled: boolean) => void;

  /** 송출 통계(WHIP 전용). 수신(WHEP) 핸들은 null 을 돌려준다. */
  getSendStats: () => Promise<LiveRtcSendStats | null>;
};

export const startWhipBroadcast = async (
  whipUrl: string,
  options: LiveRtcOptions = {},
): Promise<LiveRtcHandle> => {
  const { mediaDevices, RTCPeerConnection } = await loadWebRtcModule();

  logLiveDiagnostic("rtc.whip.start", { url: sanitizeMediaUrlForLog(whipUrl) });

  // 권한 거부 오류(NotAllowedError 등)는 그대로 올려 화면에서 권한 안내를 하게 한다.
  const stream = await mediaDevices.getUserMedia({
    audio: true,
    video: false,
  });

  const peer = new RTCPeerConnection();

  const cleanupOnError = () => {
    stream.getTracks().forEach((track) => track.stop());

    peer.close();
  };

  // 서버(믹서)는 마이크 OFF 도 "무음 송출"로 간주하므로 트랙은 유지하고 enabled 만 끈다.
  stream.getTracks().forEach((track) => {
    track.enabled = false;

    peer.addTrack(track, stream);
  });

  let sessionUrl: string | null = null;
  let authorization = "";

  try {
    const offer = await peer.createOffer();

    await peer.setLocalDescription(offer);

    await waitForIceGatheringComplete(peer);

    const sdpOffer = peer.localDescription?.sdp;

    if (!sdpOffer) {
      throw new LiveRtcError("offer", "WHIP SDP Offer 생성에 실패했어요.");
    }

    const session = await createRtcSession({
      kind: "WHIP",
      url: whipUrl,
      sdpOffer,
    });

    sessionUrl = session.sessionUrl;
    authorization = session.authorization;

    await peer.setRemoteDescription({
      type: "answer",
      sdp: session.sdpAnswer,
    });

    await waitForPeerConnected(peer);
  } catch (error) {
    logLiveDiagnostic("rtc.whip.failed", {
      stage: error instanceof LiveRtcError ? error.stage : "unknown",
      connectionState: peer.connectionState,
      iceConnectionState: peer.iceConnectionState,
    });

    cleanupOnError();

    await deleteRtcSession(sessionUrl, authorization);

    throw error;
  }

  logLiveDiagnostic("rtc.whip.connected", {
    audioTracks: stream.getAudioTracks().length,
  });

  const stopWatching = watchConnection(peer, options.onConnectionLost);

  return {
    peerConnection: peer,

    close: async () => {
      stopWatching();

      stream.getTracks().forEach((track) => track.stop());

      peer.close();

      await deleteRtcSession(sessionUrl, authorization);
    },

    setMicEnabled: (enabled) => {
      stream.getAudioTracks().forEach((track) => {
        track.enabled = enabled;
      });

      logLiveDiagnostic("rtc.whip.mic", { enabled });
    },

    setPlaybackEnabled: () => {},

    getSendStats: () =>
      collectSendStats(
        peer,
        stream.getAudioTracks()[0]?.enabled ?? null,
      ),
  };
};

export const startWhepPlayback = async (
  whepUrl: string,
  options: LiveRtcOptions = {},
): Promise<LiveRtcHandle> => {
  const { RTCPeerConnection } = await loadWebRtcModule();

  const peer = new RTCPeerConnection();

  peer.addTransceiver("audio", {
    direction: "recvonly",
  });

  let sessionUrl: string | null = null;
  let authorization = "";

  try {
    const offer = await peer.createOffer();

    await peer.setLocalDescription(offer);

    await waitForIceGatheringComplete(peer);

    const sdpOffer = peer.localDescription?.sdp;

    if (!sdpOffer) {
      throw new LiveRtcError("offer", "WHEP SDP Offer 생성에 실패했어요.");
    }

    const session = await createRtcSession({
      kind: "WHEP",
      url: whepUrl,
      sdpOffer,
    });

    sessionUrl = session.sessionUrl;
    authorization = session.authorization;

    await peer.setRemoteDescription({
      type: "answer",
      sdp: session.sdpAnswer,
    });
  } catch (error) {
    peer.close();

    await deleteRtcSession(sessionUrl, authorization);

    throw error;
  }

  const stopWatching = watchConnection(peer, options.onConnectionLost);

  return {
    peerConnection: peer,

    close: async () => {
      stopWatching();

      peer.close();

      await deleteRtcSession(sessionUrl, authorization);
    },

    setMicEnabled: () => {},

    setPlaybackEnabled: (enabled) => {
      peer.getReceivers().forEach((receiver) => {
        if (receiver.track?.kind === "audio") {
          receiver.track.enabled = enabled;
        }
      });
    },

    getSendStats: async () => null,
  };
};
