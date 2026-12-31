import { ApiSkeleton } from "@/shared/components/ApiSkeleton";
import { router, type Href } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";

import {
  type ExploreFilterSection,
  ExploreBandCard,
  ExploreFilterBar,
  ExploreFilterSheet,
  ExploreMessage,
  ExploreOptionSheet,
  useExploreFollow,
} from "@/features/fan/explore/ExploreParts";
import { FanEntryGuide, useFanEntryGuide, useFanGuideAnchor } from "@/features/fan/FanEntryGuide";
import { FanDesignIcon } from "@/features/fan/FanDesignIcon";
import { fanDesignText as textStyles } from "@/features/fan/fanDesignText";
import { mapExploreBand } from "@/features/fan/fanExploreMappers";
import { useRecommendedExploreBandsInfiniteQuery } from "@/hooks/api/fan/useFanExplore";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { Screen } from "@/shared/components/Screen";
import { TabHeader } from "@/shared/components/TabHeader";
import {
  getBandGenreLabels,
  getBandRegionLabels,
} from "@/shared/constants/bandLabels";
import { colors } from "@/shared/constants/theme";
import { useDesignPreviewStore } from "@/stores/useDesignPreviewStore";
import {
  EXPLORE_SORT_OPTIONS as SORT_OPTIONS,
  useExplorePreferenceStore,
} from "@/stores/useExplorePreferenceStore";

// 필터는 불러온 추천 밴드 안에서 거른다(키워드 없는 필터 검색 API가 없음).
// 걸러진 밴드가 이 수보다 적으면 다음 페이지를 이어서 불러온다.
const MIN_FILTERED_BANDS = 10;
// 조건에 맞는 밴드가 거의 없을 때 끝없이 불러오지 않도록 자동으로 불러올 페이지 수를 제한한다.
const MAX_AUTO_FETCH_PAGES = 5;

const previewBandImage = require("../../../assets/images/fan/preview-band.png");
const previewBands = Array.from({ length: 6 }, (_, index) => ({
  item: {
    ...mapExploreBand({}, index),
    name: "WAVY",
    description: "몽환적인 사운드와 감각적인\n스타일로 주목받는 3인조 밴드",
    isFollowing: index === 0,
  },
  genres: ["인디"],
  regions: ["서울"],
}));

export function FanExploreScreen() {
  const designPreviewEnabled = useDesignPreviewStore((state) => state.enabled);
  const isDesignPreview = __DEV__ && designPreviewEnabled;
  const [isSortSheetOpen, setIsSortSheetOpen] = useState(false);
  const [isFilterSheetOpen, setIsFilterSheetOpen] = useState(false);
  const [filterSection, setFilterSection] =
    useState<ExploreFilterSection>("genre");
  const [firstCardLaidOut, setFirstCardLaidOut] = useState(false);
  // 탐색 첫 진입은 '등록 밴드만 보기' 해제·추천순·필터 없음으로 시작하고,
  // 사용자가 바꾼 값은 화면을 다시 들어와도 유지한다.
  const registeredOnly = useExplorePreferenceStore(
    (state) => state.registeredOnly,
  );
  const setRegisteredOnly = useExplorePreferenceStore(
    (state) => state.setRegisteredOnly,
  );
  const selectedSort = useExplorePreferenceStore((state) => state.sort);
  const setSelectedSort = useExplorePreferenceStore((state) => state.setSort);
  const appliedFilters = useExplorePreferenceStore((state) => state.filters);
  const applyFilters = useExplorePreferenceStore(
    (state) => state.applyFilters,
  );
  const hasAppliedFilter = Object.values(appliedFilters).some(
    (value) => value !== "전체",
  );
  const query = useRecommendedExploreBandsInfiniteQuery(
    { size: 20, withDummy: registeredOnly ? false : undefined },
    !isDesignPreview,
  );
  const { toggleFollow, followLayer } = useExploreFollow();
  const pullToRefresh = usePullToRefresh([query]);

  const bands = useMemo(() => {
    const items = (query.data?.pages.flatMap((page) => page.items) ?? []).map(
      (band, index) => {
        const info = band.band ?? band;

        return {
          item: mapExploreBand(band, index),
          genres: getBandGenreLabels(info),
          regions: getBandRegionLabels(info),
        };
      },
    );
    const filtered = (isDesignPreview ? previewBands : items).filter(
      ({ genres, regions }) =>
        (appliedFilters.genre === "전체" ||
          genres.includes(appliedFilters.genre)) &&
        (appliedFilters.region === "전체" ||
          regions.includes(appliedFilters.region)),
    );

    return selectedSort === "인기순"
      ? [...filtered].sort(
          (a, b) => b.item.followerCount - a.item.followerCount,
        )
      : filtered;
  }, [appliedFilters, isDesignPreview, query.data, selectedSort]);

  const searchAnchor = useFanGuideAnchor();
  const sortAnchor = useFanGuideAnchor();
  const filterAnchor = useFanGuideAnchor();
  const bandAnchor = useFanGuideAnchor();
  // 첫 진입 가이드는 '등록 밴드만 보기' 해제 상태(기본값)에서 바로 띄운다.
  // 추천 밴드가 없거나 불러오지 못해도 가이드를 막지 않고,
  // 이때는 밴드 카드 안내만 빠진다(측정되지 않은 영역은 FanEntryGuide에서 건너뜀).
  const isBandListSettled = isDesignPreview || !query.isLoading;
  const guide = useFanEntryGuide(
    "explore",
    !hasAppliedFilter &&
      !isSortSheetOpen &&
      !isFilterSheetOpen &&
      isBandListSettled &&
      (bands.length === 0 || firstCardLaidOut),
    isDesignPreview,
  );
  const guideSteps = useMemo(() => [[
    {
      anchor: searchAnchor, padding: 7, radius: 19, labelPosition: "left",
      label: "원하는 밴드를\n직접 검색할 수 있어요", labelWidth: 110, labelOffsetY: 5, circleIcon: "search",
    },
    {
      anchor: sortAnchor, radius: 11, labelPosition: "below",
      label: "정렬 기준을 바꿔\n밴드를 탐색할 수 있어요", labelWidth: 116, labelOffsetX: 8.5, labelOffsetY: 8, exploreArrow: true,
    },
    {
      anchor: filterAnchor, extendAfter: sortAnchor, padding: -8, trailingInset: 9,
      radius: 12, labelPosition: "below", arrowRatio: 260 / 284,
      label: "원하는 조건으로\n밴드를 필터링할 수 있어요", labelWidth: 125, labelOffsetX: -26.5, labelOffsetY: 8, exploreArrow: true,
    },
    {
      anchor: bandAnchor, radius: 16, labelPosition: "below", arrowRatio: 295 / 348,
      label: "마음에 드는 밴드를 팔로우하고\n소식을 받아보세요", labelWidth: 155, labelOffsetX: -13, labelOffsetY: 6, exploreArrow: true,
    },
  ]] as const, [bandAnchor, filterAnchor, searchAnchor, sortAnchor]);

  const previewCount = guide.open ? 6 : hasAppliedFilter ? 3 : 5;
  const displayedBands = isDesignPreview
    ? bands.slice(0, previewCount)
    : query.isLoading || query.isError ? [] : bands;

  const loadedPageCount = query.data?.pages.length ?? 0;
  const shouldAutoFetch =
    !isDesignPreview &&
    hasAppliedFilter &&
    bands.length < MIN_FILTERED_BANDS &&
    loadedPageCount > 0 &&
    loadedPageCount < MAX_AUTO_FETCH_PAGES &&
    !!query.hasNextPage &&
    !query.isFetching &&
    !query.isError;
  const { fetchNextPage } = query;

  useEffect(() => {
    if (shouldAutoFetch) void fetchNextPage();
  }, [fetchNextPage, loadedPageCount, shouldAutoFetch]);

  return (
    <Screen edges={["top", "left", "right"]} scroll={false} contentStyle={styles.container}>
      <TabHeader
        title="탐색"
        rightContent={
          <Pressable
            ref={searchAnchor}
            accessibilityRole="button"
            accessibilityLabel="검색"
            hitSlop={12}
            onPress={() => router.push("/fan/explore/search" as Href)}
          >
            <FanDesignIcon name="search" />
          </Pressable>
        }
      />

      <ExploreFilterBar
        appliedFilters={appliedFilters}
        appliedSort={selectedSort}
        highlightSort={selectedSort === "인기순"}
        contentLabel="유형"
        guideAnchors={{ bar: filterAnchor, sort: sortAnchor }}
        registeredOnly={registeredOnly}
        onRegisteredOnlyChange={(value) => {
          if (!guide.open) setRegisteredOnly(value);
        }}
        onSortPress={() => setIsSortSheetOpen(true)}
        onFilterPress={(section) => {
          setFilterSection(section ?? "genre");
          setIsFilterSheetOpen(true);
        }}
      />

      <FlatList
        scrollEnabled={!guide.open}
        refreshing={pullToRefresh.refreshing}
        onRefresh={
          guide.open ? undefined : () => void pullToRefresh.onRefresh()
        }
        data={displayedBands}
        keyExtractor={({ item }) => item.id}
        contentContainerStyle={[
          styles.listContent,
          { paddingTop: hasAppliedFilter ? 16 : 24 },
        ]}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListHeaderComponent={
          !hasAppliedFilter ? (
            <View style={styles.intro}>
              <Text style={styles.introTitle}>회원님을 위한 추천 밴드</Text>
              <Text style={styles.introDescription}>
                회원님의 취향과 활동을 기반으로 추천해요
              </Text>
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          query.isLoading ? (
            <ApiSkeleton label="추천 밴드를 불러오는 중이에요" variant="profile" />
          ) : query.isError ? (
            <ExploreMessage
              actionLabel="추천 밴드 다시 불러오기"
              onAction={() => void query.refetch()}
            />
          ) : query.isFetchingNextPage ? undefined : (
            <ExploreMessage message="조건에 맞는 밴드가 없어요" />
          )
        }
        ListFooterComponent={
          query.isFetchingNextPage ? (
            <View style={styles.footer}>
              <ExploreMessage message="더 불러오는 중이에요" />
            </View>
          ) : undefined
        }
        renderItem={({ item: { item, genres, regions }, index }) => (
          <ExploreBandCard
            band={isDesignPreview && guide.open && item.isFollowing
              ? { ...item, isFollowing: false }
              : item}
            subtitle={`${genres.join(", ") || "장르"} · ${
              regions.join(", ") || "지역"
            }`}
            previewImage={isDesignPreview ? previewBandImage : undefined}
            guideAnchor={index === 0 ? bandAnchor : undefined}
            onGuideAnchorLayout={index === 0 ? () => setFirstCardLaidOut(true) : undefined}
            onToggleFollow={() => void toggleFollow(item)}
          />
        )}
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetchingNextPage) {
            void query.fetchNextPage();
          }
        }}
        onEndReachedThreshold={0.35}
      />

      <ExploreOptionSheet
        open={isSortSheetOpen}
        options={hasAppliedFilter ? SORT_OPTIONS.slice(1) : SORT_OPTIONS}
        selected={selectedSort}
        onClose={() => setIsSortSheetOpen(false)}
        onSelect={setSelectedSort}
      />
      <ExploreFilterSheet
        initialSection={filterSection}
        open={isFilterSheetOpen}
        selectableContent={["전체", "밴드"]}
        appliedFilters={appliedFilters}
        onClose={() => setIsFilterSheetOpen(false)}
        onApply={applyFilters}
      />

      {guide.open ? <FanEntryGuide steps={guideSteps} onClose={guide.dismiss} /> : null}
      {followLayer}
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 0,
    paddingVertical: 0,
  },
  listContent: {
    paddingLeft: 23,
    paddingRight: 22,
    paddingBottom: 24,
  },
  separator: {
    height: 12,
  },
  intro: {
    marginLeft: -3,
    marginBottom: 16,
  },
  introTitle: {
    ...textStyles.label1,
    color: colors.neutral900,
  },
  introDescription: {
    ...textStyles.caption2,
    marginTop: 4,
    color: colors.neutral600,
  },
  footer: {
    alignItems: "center",
    paddingVertical: 16,
  },
});
