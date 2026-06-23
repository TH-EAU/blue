import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { gameKeys, mapKeys, resourceKeys } from "./keys";
import { gameService } from "../services/game.service";
import { terrainService } from "../services/terrain.service";
import { mapService } from "../services/map.service";
import type { GameConfig } from "../types";

export function useGame(gameId: string | null) {
  return useQuery({
    queryKey: gameId ? gameKeys.detail(gameId) : ["games", "none"],
    queryFn: () => gameService.get(gameId!),
    enabled: !!gameId,
  });
}

export function useCreateGame() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (config: GameConfig) => {
      const game = await gameService.create(config);
      const cells = terrainService.generateIsland(config);
      // Injecter immédiatement dans le cache — la carte s'affiche sans attendre IndexedDB
      queryClient.setQueryData(mapKeys.byGame(game.id), cells);
      // Écriture IndexedDB en arrière-plan (non bloquante)
      void mapService.putCells(game.id, cells);
      return game;
    },
    onSuccess: (game) => {
      queryClient.invalidateQueries({ queryKey: gameKeys.lists() });
      queryClient.setQueryData(gameKeys.detail(game.id), game);
    },
  });
}

export function useDeleteGame() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (gameId: string) => gameService.delete(gameId),
    onSuccess: (_data, gameId) => {
      queryClient.invalidateQueries({ queryKey: gameKeys.lists() });
      queryClient.removeQueries({ queryKey: gameKeys.detail(gameId) });
      queryClient.removeQueries({ queryKey: resourceKeys.byGame(gameId) });
      queryClient.removeQueries({ queryKey: mapKeys.byGame(gameId) });
    },
  });
}
