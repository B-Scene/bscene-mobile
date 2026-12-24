import { create } from "zustand";

// 탐색 화면의 '등록 밴드만 보기' 선택값.
// 화면이 다시 마운트돼도(밴드 프로필 등 다녀오기) 사용자가 고른 값을 유지한다.
// 앱을 새로 실행하면 기본값(해제)으로 돌아간다.
type ExplorePreferenceState = {
  registeredOnly: boolean;
  setRegisteredOnly: (registeredOnly: boolean) => void;
  reset: () => void;
};

export const useExplorePreferenceStore = create<ExplorePreferenceState>(
  (set) => ({
    registeredOnly: false,
    setRegisteredOnly: (registeredOnly) => set({ registeredOnly }),
    reset: () => set({ registeredOnly: false }),
  }),
);
