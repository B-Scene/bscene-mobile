export const BAND_REGION_LABELS: Record<string, string> = {
  SEOUL: "서울",
  GYEONGGI: "경기",
  INCHEON: "인천",
  BUSAN: "부산",
  DAEGU: "대구",
  GWANGJU: "광주",
  DAEJEON: "대전",
  ULSAN: "울산",
  SEJONG: "세종",
  CHUNGBUK: "충북",
  CHUNGNAM: "충남",
  JEONBUK: "전북",
  JEONNAM: "전남",
  GYEONGBUK: "경북",
  GYEONGNAM: "경남",
  GANGWON: "강원",
  JEJU: "제주",
};

export const BAND_GENRE_LABELS: Record<string, string> = {
  INDIE: "인디",
  POP: "팝",
  POP_ROCK: "팝록",
  JAZZ: "재즈",
  BLUES: "블루스",
  ALTERNATIVE_ROCK: "얼터너티브록",
  PSYCHEDELIC_ROCK: "사이키델릭록",
  ELECTRONIC_ROCK: "일렉트로닉록",
  FOLK_ROCK: "포크록",
  PUNK_ROCK: "펑크록",
  HARD_ROCK: "하드록",
  METAL: "메탈",
  ETC: "etc.",
};

export const BAND_PART_LABELS: Record<string, string> = {
  VOCAL: "보컬",
  GUITAR: "기타",
  BASS: "베이스",
  KEYBOARD: "키보드",
  DRUM: "드럼",
  ETC: "etc",
};

export const getGenreLabel = (genre: string) =>
  BAND_GENRE_LABELS[genre] ?? genre;

export const getRegionLabel = (region: string) =>
  BAND_REGION_LABELS[region] ?? region;

export const getPartLabel = (part: string) => BAND_PART_LABELS[part] ?? part;

export const MAX_BAND_GENRES = 3;
export const MAX_BAND_REGIONS = 2;

type TagValue = string | null | undefined;

export type BandTagSource = {
  genres?: readonly TagValue[] | null;
  genre?: TagValue;
  regions?: readonly TagValue[] | null;
  region?: TagValue;
};

const collectTags = (
  list: readonly TagValue[] | null | undefined,
  single: TagValue,
) => {
  const values = Array.isArray(list) && list.length > 0 ? list : [single];

  return values.filter(
    (value): value is string =>
      typeof value === "string" && value.trim().length > 0,
  );
};

export const getBandGenreCodes = (source: BandTagSource) =>
  collectTags(source.genres, source.genre);

export const getBandRegionCodes = (source: BandTagSource) =>
  collectTags(source.regions, source.region);

export const getBandGenreLabels = (source: BandTagSource) =>
  getBandGenreCodes(source).map(getGenreLabel);

export const getBandRegionLabels = (source: BandTagSource) =>
  getBandRegionCodes(source).map(getRegionLabel);

export const formatBandGenres = (source: BandTagSource, fallback = "") =>
  getBandGenreLabels(source).join(", ") || fallback;

export const formatBandRegions = (source: BandTagSource, fallback = "") =>
  getBandRegionLabels(source).join(", ") || fallback;

export const toggleBandTag = (
  values: readonly string[],
  value: string,
  max: number,
) => {
  if (values.includes(value)) return values.filter((item) => item !== value);
  if (values.length >= max) return [...values];
  return [...values, value];
};

export type SessionBandTagSource = {
  bandGenres?: readonly TagValue[] | null;
  bandGenre?: TagValue;
  bandRegions?: readonly TagValue[] | null;
  bandRegion?: TagValue;
};

const toBandTagSource = (source: SessionBandTagSource): BandTagSource => ({
  genres: source.bandGenres,
  genre: source.bandGenre,
  regions: source.bandRegions,
  region: source.bandRegion,
});

export const getSessionBandGenreLabels = (source: SessionBandTagSource) =>
  getBandGenreLabels(toBandTagSource(source));

export const getSessionBandRegionLabels = (source: SessionBandTagSource) =>
  getBandRegionLabels(toBandTagSource(source));

export const formatSessionBandGenres = (
  source: SessionBandTagSource,
  fallback = "",
) => formatBandGenres(toBandTagSource(source), fallback);

export const formatSessionBandRegions = (
  source: SessionBandTagSource,
  fallback = "",
) => formatBandRegions(toBandTagSource(source), fallback);
