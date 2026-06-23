import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSessionStore } from "../store/session.store";
import { simulationService } from "../services/simulation.service";
import { mapService } from "../services/map.service";
import { resourcesService } from "../services/resources.service";
import { gameService } from "../services/game.service";
import { mapKeys, resourceKeys, gameKeys } from "../queries/keys";
import type { MapCell, Resources } from "../types";
import type { GameConfig, GameState } from "../types/game";

interface SimulationOptions {
  gameId: string;
  config: GameConfig;
  tickIntervalMs?: number;
}

export function useSimulation({
  gameId,
  config,
  tickIntervalMs = 750,
}: SimulationOptions) {
  const { isPlaying } = useSessionStore();
  const queryClient = useQueryClient();
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!isPlaying) {
      if (intervalRef.current) clearInterval(intervalRef.current);
      return;
    }

    intervalRef.current = setInterval(async () => {
      const cells = queryClient.getQueryData<MapCell[]>(mapKeys.byGame(gameId));
      const resources = queryClient.getQueryData<Resources>(
        resourceKeys.byGame(gameId),
      );
      if (!cells || !resources) return;

      const { updatedCells, resourceDelta } = simulationService.tick(
        cells,
        config,
        { stone: resources.stone },
      );

      if (updatedCells.length > 0) {
        queryClient.setQueryData<MapCell[]>(mapKeys.byGame(gameId), (old) => {
          if (!old) return old;
          const map = new Map(
            updatedCells.map((c) => [`${c.row}-${c.col}`, c]),
          );
          return old.map((c) => map.get(`${c.row}-${c.col}`) ?? c);
        });
      }

      const newResources: Resources = {
        gold: Math.min(
          99999,
          Math.max(0, resources.gold + (resourceDelta.gold ?? 0)),
        ),
        food: Math.min(
          9999,
          Math.max(0, resources.food + (resourceDelta.food ?? 0)),
        ),
        wood: resources.wood,
        stone: Math.min(
          9999,
          Math.max(0, resources.stone + (resourceDelta.stone ?? 0)),
        ),
        population: resourceDelta.population ?? resources.population,
      };
      queryClient.setQueryData(resourceKeys.byGame(gameId), newResources);

      void (async () => {
        if (updatedCells.length > 0)
          await mapService.putCells(gameId, updatedCells);
        await resourcesService.set(gameId, newResources);
        const game = queryClient.getQueryData<GameState>(
          gameKeys.detail(gameId),
        );
        if (game) await gameService.updateTurn(gameId, (game.turn ?? 0) + 1);
      })();
    }, tickIntervalMs);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [isPlaying, gameId, config, tickIntervalMs, queryClient]);
}
