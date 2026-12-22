import { router, type Href } from "expo-router";

import { AppHeader } from "@/shared/components/AppHeader";
import { AppState } from "@/shared/components/AppState";
import { Screen } from "@/shared/components/Screen";

const goToReplayList = () => router.replace("/fan/live/replays" as Href);

export default function FanLiveReplayRoute() {
  // 재생 인증 방식이 정리될 때까지 플레이어를 마운트하지 않는다.
  // 이 경로에서 HLS 플레이리스트와 외부 세그먼트 요청은 발생하지 않는다.
  return (
    <Screen scroll={false} contentStyle={{ paddingHorizontal: 0, paddingVertical: 0 }}>
      <AppHeader title="다시보기" onBack={goToReplayList} />
      <AppState
        title="다시보기 재생을 준비하고 있어요"
        description="재생 기능을 점검 중이에요. 잠시 후 다시 이용해 주세요."
        actionLabel="목록으로"
        onAction={goToReplayList}
      />
    </Screen>
  );
}
