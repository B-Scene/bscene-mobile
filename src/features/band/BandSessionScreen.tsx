import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { SessionFindContent } from "@/features/band/BandSessionFindScreen";
import {
  FanEntryGuide,
  useFanEntryGuide,
  useFanGuideAnchor,
} from "@/features/fan/FanEntryGuide";
import {
  FloatingCreateButton,
  INITIAL_SESSION_FILTERS,
  matchesRecruitmentFilters,
  RecruitmentPostCard,
  SessionFilterBar,
  SessionFilterSheet,
  SessionPageHeader,
  SessionStateBox,
  SessionTabs,
  type SessionFilterValues,
  type SessionTabId,
} from "@/features/session/SessionHomeParts";
import { SessionSearchView } from "@/features/session/SessionSearchView";
import { useSessionRecruitmentsInfiniteQuery } from "@/hooks/api/session/useSessionRecruitment";
import { colors } from "@/shared/constants/theme";
import type { SessionRecruitmentSort } from "@/types/session/sessionRecruitment";

const PAGE_SIZE = 20;
// 필터 적용 시 화면을 채울 만큼 결과가 모일 때까지 다음 페이지를 이어서 불러옴
const MIN_FILTERED_COUNT = 10;

export function BandSessionScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [activeTab, setActiveTab] = useState<SessionTabId>(
    params.tab === "find" ? "find" : "recruitment",
  );
  const [sort, setSort] = useState<SessionRecruitmentSort>("LATEST");
  const [recruitmentFilters, setRecruitmentFilters] =
    useState<SessionFilterValues>(INITIAL_SESSION_FILTERS);
  const [findFilters, setFindFilters] = useState<SessionFilterValues>(
    INITIAL_SESSION_FILTERS,
  );
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [guideTargetsLaidOut, setGuideTargetsLaidOut] = useState(false);
  const isFindTab = activeTab === "find";
  const filters = isFindTab ? findFilters : recruitmentFilters;
  const applyFilters = isFindTab ? setFindFilters : setRecruitmentFilters;

  const query = useSessionRecruitmentsInfiniteQuery({ size: PAGE_SIZE, sort });
  const {
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    fetchNextPage,
  } = query;
  const posts = useMemo(
    () => query.data?.pages.flatMap((page) => page.content) ?? [],
    [query.data],
  );
  const filteredPosts = useMemo(
    () =>
      posts.filter((post) =>
        matchesRecruitmentFilters(post, recruitmentFilters),
      ),
    [posts, recruitmentFilters],
  );
  // 서버 필터 의미가 확정되지 않아 클라이언트 필터 유지, 부족하면 다음 페이지 자동 조회
  const shouldAutoLoadMore =
    !isFindTab &&
    query.isSuccess &&
    filteredPosts.length < MIN_FILTERED_COUNT &&
    hasNextPage &&
    !isFetchingNextPage &&
    !isFetchNextPageError;
  const isFillingFilteredPosts =
    filteredPosts.length === 0 &&
    (hasNextPage || isFetchingNextPage) &&
    !isFetchNextPageError;
  const hasInitialError = query.isError && !query.data;

  useEffect(() => {
    if (shouldAutoLoadMore) void fetchNextPage();
  }, [fetchNextPage, shouldAutoLoadMore]);

  const loadMore = () => {
    if (!hasNextPage || isFetchingNextPage) return;

    void fetchNextPage();
  };
  const messageAnchor = useFanGuideAnchor();
  const filterAnchor = useFanGuideAnchor();
  const bookmarkAnchor = useFanGuideAnchor();
  const createAnchor = useFanGuideAnchor();
  const guide = useFanEntryGuide(
    "bandSessionRecruitment",
    guideTargetsLaidOut &&
      activeTab === "recruitment" &&
      !isSearchOpen &&
      !isFilterOpen &&
      !query.isLoading &&
      !hasInitialError &&
      filteredPosts.length > 0,
    false,
  );
  const guideSteps = useMemo(
    () => [
      [
        {
          anchor: messageAnchor,
          padding: 7,
          radius: 20,
          labelPosition: "left",
          label: "다른 세션들과\n소통할 수 있어요",
          labelWidth: 116,
        },
        {
          anchor: filterAnchor,
          paddingX: 6,
          paddingY: 2,
          radius: 24,
          labelPosition: "below",
          label: "파트, 실력대, 장르, 지역별로\n원하는 공고를 찾을 수 있어요",
          labelWidth: 190,
          labelOffsetY: 4,
        },
        {
          anchor: bookmarkAnchor,
          padding: 10,
          radius: 20,
          labelPosition: "left",
          label: "스크랩하면\n‘내 지원서 > 지원 내역’에서\n모아볼 수 있어요",
          labelWidth: 150,
        },
        {
          anchor: createAnchor,
          padding: 5,
          radius: 36,
          labelPosition: "left",
          label: "내가 원하는 세션\n모집 공고를 올려보세요",
          labelWidth: 150,
        },
      ] as const,
    ],
    [bookmarkAnchor, createAnchor, filterAnchor, messageAnchor],
  );

  const handleTabChange = (tab: SessionTabId) => {
    if (tab === "applications") {
      router.push(
        "/band/session/applications/manage" as Parameters<typeof router.push>[0],
      );
      return;
    }

    setActiveTab(tab);
  };

  if (isSearchOpen) {
    return (
      <SafeAreaView edges={["top"]} style={styles.safeArea}>
        <SessionSearchView
          mode={isFindTab ? "find" : "recruitment"}
          values={filters}
          onBack={() => setIsSearchOpen(false)}
          onApplyFilters={applyFilters}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={["top"]} style={styles.safeArea}>
      <View style={styles.container}>
        <SessionPageHeader
          messageAnchor={messageAnchor}
          onSearch={() => setIsSearchOpen(true)}
          onMessages={() =>
            router.push(
              "/band/session/messages" as Parameters<typeof router.push>[0],
            )
          }
        />

        <SessionTabs activeTab={activeTab} onTabChange={handleTabChange} />

        <SessionFilterBar
          guideAnchor={filterAnchor}
          values={filters}
          sort={isFindTab ? "LATEST" : sort}
          sortOptions={isFindTab ? ["LATEST"] : undefined}
          showBottomBorder={!isFindTab}
          compactHeight={isFindTab}
          onSortChange={isFindTab ? () => undefined : setSort}
          onOpenFilter={() => setIsFilterOpen(true)}
        />

        {isFindTab ? (
          <SessionFindContent values={findFilters} />
        ) : query.isLoading || isFillingFilteredPosts ? (
          <View style={styles.stateArea}>
            <SessionStateBox text="모집 공고를 불러오고 있어요" />
          </View>
        ) : hasInitialError ? (
          <View style={styles.stateArea}>
            <SessionStateBox
              text="모집 공고를 불러오지 못했어요"
              onRetry={() => void query.refetch()}
            />
          </View>
        ) : filteredPosts.length === 0 ? (
          <View style={styles.stateArea}>
            {isFetchNextPageError ? (
              <SessionStateBox
                text="모집 공고를 더 불러오지 못했어요"
                onRetry={() => void fetchNextPage()}
              />
            ) : (
              <SessionStateBox text="선택한 조건에 맞는 모집 공고가 없어요" />
            )}
          </View>
        ) : (
          <FlatList
            data={filteredPosts}
            keyExtractor={(item) => String(item.sessionRecruitmentId)}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            renderItem={({ item, index }) => (
              <RecruitmentPostCard
                item={item}
                bookmarkAnchor={index === 0 ? bookmarkAnchor : undefined}
                onBookmarkLayout={
                  index === 0 ? () => setGuideTargetsLaidOut(true) : undefined
                }
              />
            )}
            refreshing={query.isRefetching && !isFetchingNextPage}
            onRefresh={() => void query.refetch()}
            onEndReached={loadMore}
            onEndReachedThreshold={0.4}
            ListFooterComponent={
              isFetchingNextPage ? (
                <ActivityIndicator
                  color={colors.neutral600}
                  style={styles.listFooter}
                />
              ) : undefined
            }
          />
        )}

        {!isFindTab ? (
          <FloatingCreateButton
            guideAnchor={createAnchor}
            onPress={() =>
              router.push(
                "/band/session/recruitments/form" as Parameters<
                  typeof router.push
                >[0],
              )
            }
          />
        ) : null}

        <SessionFilterSheet
          open={isFilterOpen}
          values={filters}
          onApply={applyFilters}
          onClose={() => setIsFilterOpen(false)}
        />

        {guide.open ? (
          <FanEntryGuide
            tone="band"
            title="세션 모집 안내"
            steps={guideSteps}
            onClose={guide.dismiss}
          />
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.white,
  },
  container: {
    flex: 1,
    backgroundColor: colors.white,
  },
  stateArea: {
    paddingHorizontal: 22,
    paddingTop: 20,
  },
  listContent: {
    gap: 12,
    paddingHorizontal: 22,
    paddingTop: 16,
    paddingBottom: 100,
  },
  listFooter: {
    paddingVertical: 12,
  },
});
