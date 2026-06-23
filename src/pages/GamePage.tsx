import { useEffect, useCallback, useRef } from "react";
import { Container, Title } from "@mantine/core";
import { useSessionStore } from "../store/session.store";
import { useCreateGame } from "../queries/game.queries";
import { mapService } from "../services/map.service";
import { resourcesService } from "../services/resources.service";
import { simulationService } from "../services/simulation.service";
import { mapKeys, resourceKeys } from "../queries/keys";
import { useQueryClient } from "@tanstack/react-query";
import { GameLayout } from "../components/GameLayout";
import type { GameConfig, MapCell, Resources } from "../types";

const DEFAULT_CONFIG: GameConfig = {
  cols: 200,
  rows: 75,
  cellSize: 16,
  seed: 0,
  tickIntervalMs: 150,
};

export function GamePage() {
  const { currentGameId, setGameId } = useSessionStore();
  const { mutateAsync: createGame } = useCreateGame();
  const queryClient = useQueryClient();
  const createStarted = useRef(false);

  const startNewGame = useCallback(async () => {
    const config: GameConfig = {
      ...DEFAULT_CONFIG,
      seed: Math.floor(Math.random() * 99999),
    };
    const game = await createGame(config);
    setGameId(game.id);
  }, [createGame, setGameId]);

  useEffect(() => {
    if (!currentGameId && !createStarted.current) {
      createStarted.current = true;
      void startNewGame();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleStep = useCallback(async () => {
    if (!currentGameId) return;
    const cells = queryClient.getQueryData<MapCell[]>(
      mapKeys.byGame(currentGameId),
    );
    const resources = queryClient.getQueryData<Resources>(
      resourceKeys.byGame(currentGameId),
    );
    if (!cells || !resources) return;
    const { updatedCells, resourceDelta } = simulationService.tick(
      cells,
      DEFAULT_CONFIG,
      { stone: resources.stone },
    );
    if (updatedCells.length > 0) {
      queryClient.setQueryData<MapCell[]>(
        mapKeys.byGame(currentGameId),
        (old) => {
          if (!old) return old;
          const map = new Map(
            updatedCells.map((c) => [`${c.row}-${c.col}`, c]),
          );
          return old.map((c) => map.get(`${c.row}-${c.col}`) ?? c);
        },
      );
      await mapService.putCells(currentGameId, updatedCells);
    }
    const newRes: Resources = {
      ...resources,
      gold: Math.max(0, resources.gold + (resourceDelta.gold ?? 0)),
      food: Math.max(0, resources.food + (resourceDelta.food ?? 0)),
      stone: Math.max(0, resources.stone + (resourceDelta.stone ?? 0)),
      population: resourceDelta.population ?? resources.population,
    };
    queryClient.setQueryData(resourceKeys.byGame(currentGameId), newRes);
    await resourcesService.set(currentGameId, newRes);
  }, [currentGameId, queryClient]);

  if (!currentGameId) return null;

  return (
    <Container size="lg" py="md">
      <Title order={4} mb="xs">
        🏝 Île Urbanisation
      </Title>
      <GameLayout
        gameId={currentGameId}
        config={DEFAULT_CONFIG}
        onStep={handleStep}
        onReset={startNewGame}
      />
    </Container>
  );
}
