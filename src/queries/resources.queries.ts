import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { resourceKeys } from "./keys";
import { resourcesService } from "../services/resources.service";
import type { ResourceDelta } from "../types";

export function useResources(gameId: string | null) {
  return useQuery({
    queryKey: gameId ? resourceKeys.byGame(gameId) : ["resources", "none"],
    queryFn: () => resourcesService.get(gameId!),
    enabled: !!gameId,
  });
}

export function useUpdateResources(gameId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (delta: ResourceDelta) =>
      resourcesService.update(gameId, delta),
    onSuccess: (updated) => {
      queryClient.setQueryData(resourceKeys.byGame(gameId), updated);
    },
  });
}
