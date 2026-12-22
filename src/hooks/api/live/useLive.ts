import {
    useInfiniteQuery,
    useMutation,
    useQuery,
    useQueryClient,
} from "@tanstack/react-query";

import {
    acceptCoHostUpgrade,
    cancelLiveReservation,
    closeLive,
    createLive,
    enterLive,
    getLiveReservation,
    getLiveNowList,
    getReplayList,
    getReplayPlayback,
    getScheduledLiveList,
    getLiveHome,
    getLiveSummary,
    leaveLive,
    requestCoHostUpgrade,
    requestLiveReplay,
    respondCoHostInvitation,
    toggleLiveAlarm,
    updateLiveReservation,
} from "@/api/live/live";

import type {
    CreateLiveRequest,
    LiveNowListFilter,
    ReplayListFilter,
    ReplaySort,
    UpdateLiveReservationRequest,
} from "@/types/live/live";

export const liveKeys = {
  all: [
    "live",
  ] as const,

  home: () => [
    ...liveKeys.all,
    "home",
  ] as const,

  room: (
    liveId: number,
  ) => [
    ...liveKeys.all,
    "room",
    liveId,
  ] as const,

  liveNow: (
    filter: LiveNowListFilter,
  ) => [
    ...liveKeys.all,
    "liveNow",
    filter,
  ] as const,

  scheduled: (
    following: boolean,
  ) => [
    ...liveKeys.all,
    "scheduled",
    following,
  ] as const,

  replays: (
    filter: ReplayListFilter,
    sort: ReplaySort,
  ) => [
    ...liveKeys.all,
    "replays",
    filter,
    sort,
  ] as const,

  replayPlayback: (
    liveId: number,
  ) => [
    ...liveKeys.all,
    "replayPlayback",
    liveId,
  ] as const,

  reservation: (
    liveId: number,
  ) => [
    ...liveKeys.all,
    "reservation",
    liveId,
  ] as const,

  summary: (
    liveId: number | null,
  ) => [
    ...liveKeys.all,
    "summary",
    liveId,
  ] as const,
};

export const useLiveSummaryQuery =
  (
    liveId: number | null,
  ) => {
    return useQuery({
      queryKey:
        liveKeys.summary(
          liveId,
        ),
      queryFn: () =>
        getLiveSummary(
          liveId as number,
        ),
      enabled:
        liveId !== null,
      staleTime: 0,
      refetchOnWindowFocus: false,
    });
  };

export const useRequestLiveReplayMutation =
  () => {
    const queryClient =
      useQueryClient();

    return useMutation({
      mutationFn:
        requestLiveReplay,
      onSuccess: (
        _,
        liveId,
      ) => {
        void queryClient.invalidateQueries({
          queryKey:
            liveKeys.replayPlayback(
              liveId,
            ),
        });

        void queryClient.invalidateQueries({
          queryKey: [
            ...liveKeys.all,
            "replays",
          ],
        });

        // 라이브 홈(팬 모드 다시보기 섹션 포함)도 다시 불러온다.
        // 서버 업로드가 비동기라 즉시 목록에 없을 수 있다.
        void queryClient.invalidateQueries({
          queryKey:
            liveKeys.home(),
        });
      },
    });
  };

export const useLiveHomeQuery =
  (enabled = true) => {
    return useQuery({
      queryKey:
        liveKeys.home(),

      queryFn:
        getLiveHome,

      enabled,

      staleTime:
        1000 * 10,

      refetchInterval:
        1000 * 15,
    });
  };

export const useCreateLiveMutation =
  () => {
    const queryClient =
      useQueryClient();

    return useMutation({
      mutationFn: (
        body: CreateLiveRequest,
      ) =>
        createLive(body),

      onSuccess: () => {
        queryClient.invalidateQueries({
          queryKey:
            liveKeys.home(),
        });
      },
    });
  };

export const useLiveNowInfiniteQuery =
  (
    filter: LiveNowListFilter =
      "all",
    enabled = true,
  ) => {
    return useInfiniteQuery({
      queryKey:
        liveKeys.liveNow(
          filter,
        ),

      queryFn: ({
        pageParam,
      }) =>
        getLiveNowList({
          filter,
          cursor:
            pageParam,
        }),

      initialPageParam:
        undefined as
          | number
          | undefined,

      getNextPageParam: (
        lastPage,
      ) =>
        lastPage.pageInfo
          .hasNext
          ? lastPage.pageInfo
              .nextCursor ??
            undefined
          : undefined,

      enabled,
    });
  };

export const useScheduledLiveInfiniteQuery =
  (
    following = false,
    enabled = true,
  ) => {
    return useInfiniteQuery({
      queryKey:
        liveKeys.scheduled(
          following,
        ),

      queryFn: ({
        pageParam,
      }) =>
        getScheduledLiveList({
          following,
          cursor:
            pageParam,
        }),

      initialPageParam:
        undefined as
          | number
          | undefined,

      getNextPageParam: (
        lastPage,
      ) =>
        lastPage.pageInfo
          .hasNext
          ? lastPage.pageInfo
              .nextCursor ??
            undefined
          : undefined,

      enabled,
    });
  };

export const useReplayListInfiniteQuery =
  (
    filter: ReplayListFilter =
      "all",
    sort: ReplaySort =
      "LATEST",
    enabled = true,
  ) => {
    return useInfiniteQuery({
      queryKey:
        liveKeys.replays(
          filter,
          sort,
        ),

      queryFn: ({
        pageParam,
      }) =>
        getReplayList({
          filter,
          sort,
          cursor:
            pageParam,
        }),

      initialPageParam:
        undefined as
          | number
          | undefined,

      getNextPageParam: (
        lastPage,
      ) =>
        lastPage.pageInfo
          .hasNext
          ? lastPage.pageInfo
              .nextCursor ??
            undefined
          : undefined,

      enabled,
    });
  };

export const useReplayPlaybackQuery =
  (
    liveId: number,
    enabled = true,
  ) => {
    return useQuery({
      queryKey:
        liveKeys.replayPlayback(
          liveId,
        ),

      queryFn: () =>
        getReplayPlayback(
          liveId,
        ),

      // This read increments the server's replay view count. Automatic retries,
      // remounts and focus refreshes must not count the same visit again.
      retry: false,
      staleTime: Infinity,
      refetchOnMount: false,
      refetchOnWindowFocus: false,

      enabled:
        liveId > 0 &&
        enabled,
    });
  };

export const useLiveReservationQuery =
  (
    liveId: number,
  ) => {
    return useQuery({
      queryKey:
        liveKeys.reservation(
          liveId,
        ),

      queryFn: () =>
        getLiveReservation(
          liveId,
        ),

      enabled:
        liveId > 0,
    });
  };

export const useEnterLiveMutation =
  () => {
    return useMutation({
      mutationFn:
        enterLive,
    });
  };

export const useUpdateLiveReservationMutation =
  () => {
    const queryClient =
      useQueryClient();

    return useMutation({
      mutationFn: ({
        liveId,
        body,
      }: {
        liveId: number;
        body: UpdateLiveReservationRequest;
      }) =>
        updateLiveReservation({
          liveId,
          body,
        }),

      onSuccess: (
        _data,
        variables,
      ) => {
        queryClient.invalidateQueries({
          queryKey:
            liveKeys.home(),
        });
        queryClient.invalidateQueries({
          queryKey:
            liveKeys.reservation(
              variables.liveId,
            ),
        });
      },
    });
  };

export const useCancelLiveReservationMutation =
  () => {
    const queryClient =
      useQueryClient();

    return useMutation({
      mutationFn:
        cancelLiveReservation,

      onSuccess: () => {
        queryClient.invalidateQueries({
          queryKey:
            liveKeys.home(),
        });
      },
    });
  };

export const useLeaveLiveMutation =
  () => {
    const queryClient =
      useQueryClient();

    return useMutation({
      mutationFn:
        leaveLive,

      onSuccess: () => {
        queryClient.invalidateQueries({
          queryKey:
            liveKeys.home(),
        });
      },
    });
  };

export const useCloseLiveMutation =
  () => {
    const queryClient =
      useQueryClient();

    return useMutation({
      mutationFn:
        closeLive,

      onSuccess: () => {
        queryClient.invalidateQueries({
          queryKey:
            liveKeys.home(),
        });
      },
    });
  };

export const useRequestCoHostUpgradeMutation =
  () => {
    return useMutation({
      mutationFn:
        requestCoHostUpgrade,
    });
  };

export const useAcceptCoHostUpgradeMutation =
  () => {
    return useMutation({
      mutationFn: ({
        liveId,
        userId,
      }: {
        liveId: number;
        userId: number;
      }) =>
        acceptCoHostUpgrade(
          liveId,
          userId,
        ),
    });
  };

export const useRespondCoHostInvitationMutation =
  () => {
    return useMutation({
      mutationFn: ({
        liveId,
        isAccepted,
      }: {
        liveId: number;
        isAccepted: boolean;
      }) =>
        respondCoHostInvitation(
          liveId,
          isAccepted,
        ),
    });
  };

export const useToggleLiveAlarmMutation =
  () => {
    const queryClient =
      useQueryClient();

    return useMutation({
      mutationFn:
        toggleLiveAlarm,

      onSuccess: () => {
        queryClient.invalidateQueries({
          queryKey:
            liveKeys.home(),
        });
      },
    });
  };
