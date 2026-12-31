import { create } from "zustand";

export const EXPLORE_SORT_OPTIONS = ["추천순", "정확도순", "인기순"] as const;
export type ExploreSortOption = (typeof EXPLORE_SORT_OPTIONS)[number];

export type ExploreFilterValues = {
  genre: string;
  region: string;
  content: string;
};

const DEFAULT_FILTERS: ExploreFilterValues = {
  genre: "전체",
  region: "전체",
  content: "전체",
};

// 탐색 화면의 '등록 밴드만 보기', 정렬, 필터 선택값.
// 화면이 다시 마운트돼도(밴드 프로필 등 다녀오기) 사용자가 고른 값을 유지한다.
// 앱을 새로 실행하거나 로그아웃하면 기본값으로 돌아간다.
type ExplorePreferenceState = {
  registeredOnly: boolean;
  sort: ExploreSortOption;
  filters: ExploreFilterValues;
  setRegisteredOnly: (registeredOnly: boolean) => void;
  setSort: (sort: ExploreSortOption) => void;
  // 필터를 바꾸면 정렬도 함께 맞춘다.
  // 필터가 없으면 추천순, 필터가 있으면 인기순은 유지하고 나머지는 정확도순.
  applyFilters: (filters: ExploreFilterValues) => void;
  reset: () => void;
};

export const useExplorePreferenceStore = create<ExplorePreferenceState>(
  (set) => ({
    registeredOnly: false,
    sort: "추천순",
    filters: DEFAULT_FILTERS,
    setRegisteredOnly: (registeredOnly) => set({ registeredOnly }),
    setSort: (sort) => set({ sort }),
    applyFilters: (filters) =>
      set((state) => {
        const hasFilter = Object.values(filters).some(
          (value) => value !== "전체",
        );
        const sort: ExploreSortOption = !hasFilter
          ? "추천순"
          : state.sort === "인기순"
            ? "인기순"
            : "정확도순";

        return { filters, sort };
      }),
    reset: () =>
      set({ registeredOnly: false, sort: "추천순", filters: DEFAULT_FILTERS }),
  }),
);
