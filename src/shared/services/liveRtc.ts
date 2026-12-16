export type LiveRtcOptions = {
  onConnectionLost?: () => void;
};

/** 실패 구간을 구분하기 위한 단계 코드 (liveRtc.native.ts 와 동일) */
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

export type LiveRtcSendStats = {
  connectionState: string;
  iceConnectionState: string;
  trackEnabled: boolean | null;
  packetsSent: number | null;
  bytesSent: number | null;
  totalAudioEnergy: number | null;
  audioLevel: number | null;
};

export type LiveRtcHandle = {
  peerConnection: null;

  close:
    () => Promise<void>;

  setMicEnabled: (
    enabled: boolean,
  ) => void;

  setPlaybackEnabled: (
    enabled: boolean,
  ) => void;

  getSendStats: () => Promise<LiveRtcSendStats | null>;
};

const createWebRtcUnsupportedError =
  () => {
    return new Error(
      "모바일 Live 송출 기능은 iOS 또는 Android Development Build에서 사용할 수 있어요.",
    );
  };

export const startWhipBroadcast =
  async (
    _whipUrl: string,
    _options?: LiveRtcOptions,
  ): Promise<LiveRtcHandle> => {
    throw createWebRtcUnsupportedError();
  };

export const startWhepPlayback =
  async (
    _whepUrl: string,
    _options?: LiveRtcOptions,
  ): Promise<LiveRtcHandle> => {
    throw createWebRtcUnsupportedError();
  };
