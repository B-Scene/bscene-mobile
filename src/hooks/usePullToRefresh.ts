import { useState } from "react";

type RefreshableQuery = {
  isEnabled: boolean;
  refetch: () => Promise<unknown>;
};

export function usePullToRefresh(queries: RefreshableQuery[]) {
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = async () => {
    if (refreshing) return;

    setRefreshing(true);

    try {
      await Promise.all(
        queries.filter((query) => query.isEnabled).map((query) => query.refetch()),
      );
    } finally {
      setRefreshing(false);
    }
  };

  return { refreshing, onRefresh };
}
