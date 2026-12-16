// 라이브 미디어(MediaMTX WHIP/WHEP/HLS)와 다시보기 재생 요청에 쓰는 인증 정보.
// 토큰 원문·인증 헤더·서명 URL 은 로그에 남기지 않는다.

const BASE64 =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=";

const base64EncodeAscii = (value: string) => {
  let output = "";
  let index = 0;

  while (index < value.length) {
    const chr1 = value.charCodeAt(index++);
    const chr2 = value.charCodeAt(index++);
    const chr3 = value.charCodeAt(index++);

    const enc1 = chr1 >> 2;
    const enc2 = ((chr1 & 3) << 4) | (chr2 >> 4);
    let enc3 = ((chr2 & 15) << 2) | (chr3 >> 6);
    let enc4 = chr3 & 63;

    if (Number.isNaN(chr2)) {
      enc3 = 64;
      enc4 = 64;
    } else if (Number.isNaN(chr3)) {
      enc4 = 64;
    }

    output +=
      BASE64.charAt(enc1) +
      BASE64.charAt(enc2) +
      BASE64.charAt(enc3) +
      BASE64.charAt(enc4);
  }

  return output;
};

/**
 * MediaMTX 는 HTTP 인증 훅(/api/internal/mediamtx/auth)으로 Basic 인증의 "비밀번호"에 담긴
 * 서비스 Access Token 을 검증한다. Bearer 헤더는 비밀번호가 비어 401 이 된다.
 * WHIP·WHEP 송출/수신과 라이브 HLS(index.m3u8, 세그먼트) 요청에 모두 사용한다.
 */
export const createLiveMediaAuthorization = (accessToken: string) =>
  `Basic ${base64EncodeAscii(`bscene:${accessToken}`)}`;

/**
 * 다시보기 플레이리스트(/api/lives/{id}/replay/playlist)는 Bearer 헤더 또는 access_token 쿠키로 인증한다.
 * 플레이리스트 안의 세그먼트는 S3 서명 URL 이라, 플레이어가 같은 헤더를 세그먼트 요청에도 붙이면
 * S3 가 "인증 방식 중복"으로 거부한다. 그래서 S3 가 무시하는 쿠키 헤더로 플레이리스트만 인증한다.
 */
export const createReplayPlaylistHeaders = (accessToken: string) => ({
  Cookie: `access_token=${accessToken}`,
});

const SIGNED_URL_PARAMS = [
  "X-Amz-Signature",
  "X-Amz-Credential",
  "X-Amz-Algorithm",
  "access_token",
];

/** URL 자체에 인증 정보(서명·토큰)가 들어 있으면 별도 인증 헤더를 붙이지 않는다. */
export const hasUrlAuthorization = (url: string) =>
  SIGNED_URL_PARAMS.some((param) => url.includes(`${param}=`));

/** 진단 로그용: 쿼리스트링(서명·토큰)과 사용자 정보를 제거한 URL */
export const sanitizeMediaUrlForLog = (url: string | null | undefined) => {
  if (!url) {
    return "(empty)";
  }

  return url.replace(/\/\/[^@/]+@/, "//").split(/[?#]/)[0];
};
