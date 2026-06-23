import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSessionStore } from "../store/session.store";
import { mapKeys, resourceKeys } from "../queries/keys";
import { mapService } from "../services/map.service";
import { resourcesService } from "../services/resources.service";
import { CellType, TerrainType } from "../types/terrain";
import {
  getRoadCost,
  canPlaceRoad,
  canPlaceFarm,
  canPlaceQuarry,
  canDeforest,
  TOOL_COSTS,
  DEFOREST_YIELD,
} from "../engine/rules";
import { hasRoadNearby } from "../engine/pathfinding";
import type { MapCell, Resources } from "../types";
import type { GameConfig } from "../types/game";

export function useTool(gameId: string, config: GameConfig) {
  const { tool, setInfo } = useSessionStore();
  const queryClient = useQueryClient();

  const applyTool = useCallback(
    async (row: number, col: number) => {
      const cells = queryClient.getQueryData<MapCell[]>(mapKeys.byGame(gameId));
      const resources = queryClient.getQueryData<Resources>(
        resourceKeys.byGame(gameId),
      );
      if (!cells || !resources) return;

      const cell = cells.find((c) => c.row === row && c.col === col);
      if (!cell) return;

      const grid: (MapCell | undefined)[][] = Array.from(
        { length: config.rows },
        () => new Array(config.cols).fill(undefined),
      );
      for (const c of cells) grid[c.row][c.col] = c;

      let updatedCells: MapCell[] = [];
      let resourceDelta: Partial<Resources> = {};

      if (tool === "road") {
        const { ok, reason } = canPlaceRoad(cell);
        if (!ok) {
          setInfo(reason ?? "");
          return;
        }
        const cost = getRoadCost(cell);
        if (resources.gold < cost) {
          setInfo(`Pas assez d'or (${cost}💰 requis)`);
          return;
        }
        updatedCells = [{ ...cell, cellType: CellType.ROAD, buildingSize: 1 }];
        resourceDelta = { gold: -cost };
        setInfo(`Route posée (${cost}💰)`);
      } else if (tool === "clear") {
        const { ok, reason } = canDeforest(cell);
        if (!ok) {
          setInfo(reason ?? "");
          return;
        }
        updatedCells = [{ ...cell, cellType: CellType.CLEAR }];
        resourceDelta = { wood: DEFOREST_YIELD.wood };
        setInfo(`+${DEFOREST_YIELD.wood}🪵`);
      } else if (tool === "farm") {
        const { ok, reason } = canPlaceFarm(cell);
        if (!ok) {
          setInfo(reason ?? "");
          return;
        }
        if (resources.wood < TOOL_COSTS.farm.wood) {
          setInfo(`${TOOL_COSTS.farm.wood}🪵 requis`);
          return;
        }
        updatedCells = [{ ...cell, cellType: CellType.FARM }];
        resourceDelta = { wood: -TOOL_COSTS.farm.wood };
        setInfo("Champ créé");
      } else if (tool === "quarry") {
        const nearRoad = hasRoadNearby(grid, row, col, 4, config);
        const { ok, reason } = canPlaceQuarry(cell, nearRoad);
        if (!ok) {
          setInfo(reason ?? "");
          return;
        }
        if (resources.wood < TOOL_COSTS.quarry.wood) {
          setInfo(`${TOOL_COSTS.quarry.wood}🪵 requis`);
          return;
        }
        updatedCells = [{ ...cell, cellType: CellType.QUARRY }];
        resourceDelta = { wood: -TOOL_COSTS.quarry.wood };
        setInfo("Carrière ouverte");
      } else if (tool === "demolish") {
        let anchor = cell;
        if (
          (cell.cellType === CellType.HOUSE ||
            cell.cellType === CellType.SHOP ||
            cell.cellType === CellType.SCHOOL) &&
          cell.buildingSize === 0
        ) {
          for (let dr = -3; dr <= 0; dr++) {
            for (let dc = -3; dc <= 0; dc++) {
              const candidate = grid[row + dr]?.[col + dc];
              if (
                candidate &&
                candidate.buildingSize > 0 &&
                candidate.cellType === cell.cellType
              ) {
                anchor = candidate;
                break;
              }
            }
          }
        }

        if (
          anchor.cellType === CellType.HOUSE ||
          anchor.cellType === CellType.SHOP ||
          anchor.cellType === CellType.SCHOOL
        ) {
          const sz = anchor.buildingSize || 1;
          for (let dr = 0; dr < sz; dr++) {
            for (let dc = 0; dc < sz; dc++) {
              const tc = grid[anchor.row + dr]?.[anchor.col + dc];
              if (tc) {
                updatedCells.push({
                  ...tc,
                  cellType:
                    tc.terrainType === TerrainType.FOREST
                      ? CellType.CLEAR
                      : (tc.terrainType as unknown as (typeof CellType)[keyof typeof CellType]),
                  buildingSize: 1,
                  growProgress: 0,
                  cellAge: 0,
                });
              }
            }
          }
          setInfo("Bâtiment démoli");
        } else if (cell.cellType === CellType.ROAD) {
          updatedCells = [
            {
              ...cell,
              cellType:
                cell.terrainType === TerrainType.WATER
                  ? CellType.WATER
                  : cell.terrainType === TerrainType.CLIFF
                    ? CellType.CLIFF
                    : CellType.CLEAR,
              buildingSize: 1,
            },
          ];
          setInfo("Route supprimée");
        } else if (cell.cellType === CellType.FARM) {
          updatedCells = [{ ...cell, cellType: CellType.CLEAR }];
          setInfo("Champ retiré");
        } else if (cell.cellType === CellType.QUARRY) {
          updatedCells = [{ ...cell, cellType: CellType.CLIFF }];
          setInfo("Carrière fermée");
        } else {
          setInfo("Rien à démolir ici");
          return;
        }
      }

      if (updatedCells.length === 0) return;

      const newResources: Resources = {
        ...resources,
        gold: Math.max(0, resources.gold + (resourceDelta.gold ?? 0)),
        food: Math.max(0, resources.food + (resourceDelta.food ?? 0)),
        wood: Math.max(0, resources.wood + (resourceDelta.wood ?? 0)),
        stone: Math.max(0, resources.stone + (resourceDelta.stone ?? 0)),
      };

      queryClient.setQueryData<MapCell[]>(mapKeys.byGame(gameId), (old) => {
        if (!old) return old;
        const map = new Map(updatedCells.map((c) => [`${c.row}-${c.col}`, c]));
        return old.map((c) => map.get(`${c.row}-${c.col}`) ?? c);
      });
      queryClient.setQueryData(resourceKeys.byGame(gameId), newResources);

      await mapService.putCells(gameId, updatedCells);
      await resourcesService.set(gameId, newResources);
    },
    [tool, gameId, config, queryClient, setInfo],
  );

  return { applyTool };
}
