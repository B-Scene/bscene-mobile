import { useMutation } from "@tanstack/react-query";

import { withdrawUser } from "@/api/user/withdraw";

export const useWithdrawMutation = () =>
  useMutation({
    mutationFn: withdrawUser,
  });
