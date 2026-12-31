import {
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { useEffect, useState, type PropsWithChildren } from "react";

import { useAuthStore } from "@/stores/useAuthStore";

export function AppProviders({ children }: PropsWithChildren) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        queryCache: new QueryCache(),
        defaultOptions: {
          queries: {
            retry: 1,
            staleTime: 1000 * 30,
          },
        },
      }),
  );

  useEffect(
    () =>
      useAuthStore.subscribe((current, previous) => {
        if (
          current.user?.userId !== previous.user?.userId ||
          (previous.status === "authenticated" && current.status === "guest")
        ) {
          queryClient.clear();
        }
      }),
    [queryClient],
  );

  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}
