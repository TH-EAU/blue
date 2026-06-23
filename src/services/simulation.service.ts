import type { MapCell, Resources } from "../types";
import { CellType } from "../types/terrain";
import {
  isAdjacentRoad,
  hasRoadNearby,
  forestNearby,
  blockFree,
  blockAdjacentRoad,
  isConnectedToHouse,
} from "../engine/pathfinding";

export interface SimulationResult {
  updatedCells: MapCell[];
  resourceDelta: Partial<Resources>;
}

// Stone cost per building: size² cells
function buildingStoneCost(size: number): number {
  return size * size;
}

export const simulationService = {
  tick(
    cells: MapCell[],
    config: { cols: number; rows: number },
    currentResources: Pick<Resources, "stone">,
  ): SimulationResult {
    const grid = buildGrid(cells, config);
    const updatedCells: MapCell[] = [];
    const delta: Partial<Resources> = {
      gold: 0,
      food: 0,
      stone: 0,
      population: 0,
    };

    let houses = 0,
      shops = 0,
      schools = 0;
    let totalInhabitants = 0;

    // Production pass
    for (const cell of cells) {
      const { row, col, cellType, buildingSize } = cell;
      if (cellType === CellType.FARM) {
        const fb = Math.min(forestNearby(grid, row, col, 6, config), 30) / 30;
        delta.food! += 0.25 + fb * 0.5;
      }
      if (
        cellType === CellType.QUARRY &&
        hasRoadNearby(grid, row, col, 3, config) &&
        isConnectedToHouse(grid, row, col, 3, config)
      ) {
        delta.stone! += 0.4;
      }
      if (cellType === CellType.HOUSE && buildingSize > 0) {
        delta.gold! += 0.3 * buildingSize;
        houses++;
        totalInhabitants += buildingSize * 2; // 2 inhabitants per cell
      }
      if (cellType === CellType.SHOP && buildingSize > 0) {
        delta.gold! += 0.7 * buildingSize;
        shops++;
      }
      if (cellType === CellType.SCHOOL && buildingSize > 0) {
        delta.gold! += 0.2 * buildingSize;
        schools++;
      }
    }

    // Food consumed by inhabitants each tick
    delta.food! -= totalInhabitants * 0.05;

    delta.population = totalInhabitants;

    // Grow animation pass
    for (const cell of cells) {
      if (
        (cell.cellType === CellType.HOUSE ||
          cell.cellType === CellType.SHOP ||
          cell.cellType === CellType.SCHOOL) &&
        cell.buildingSize > 0 &&
        cell.growProgress < 1
      ) {
        updatedCells.push({
          ...cell,
          growProgress: Math.min(
            1,
            cell.growProgress + 0.08 + Math.random() * 0.06,
          ),
        });
      }
    }

    // Urbanism emergence pass
    const candidates = cells
      .filter(
        (c) =>
          (c.cellType === CellType.CLEAR || c.cellType === CellType.BEACH) &&
          isAdjacentRoad(grid, c.row, c.col, config),
      )
      .map((c) => ({ ...c, cellAge: c.cellAge + 1 }));

    const eligible = candidates.filter((c) => {
      const prob = Math.max(0, (c.cellAge - 8) / 180) * 0.6;
      return Math.random() < prob;
    });

    // Shuffle
    for (let i = eligible.length - 1; i > 0; i--) {
      const j = (Math.random() * i) | 0;
      [eligible[i], eligible[j]] = [eligible[j], eligible[i]];
    }

    let spawned = 0;
    for (const candidate of eligible) {
      if (spawned >= 2) break;
      if ((delta.food ?? 0) < -1) break; // stopper si déficit alimentaire sévère

      let type:
        | typeof CellType.HOUSE
        | typeof CellType.SHOP
        | typeof CellType.SCHOOL = CellType.HOUSE;
      const roll = Math.random();
      if (shops < Math.floor(houses / 4) && houses > 3 && roll < 0.25)
        type = CellType.SHOP;
      else if (schools < Math.floor(houses / 6) && houses > 6 && roll < 0.12)
        type = CellType.SCHOOL;

      // Taille minimale 2x2 pour les maisons, 2x2 ou 3x3 sinon
      const sr = Math.random();
      let size = 2; // minimum 2x2
      if (sr < 0.3 && type === CellType.HOUSE) size = 3;

      for (let s = size; s >= 2; s--) {
        if (
          blockFree(grid, candidate.row, candidate.col, s, config) &&
          blockAdjacentRoad(grid, candidate.row, candidate.col, s, config)
        ) {
          const stoneCost = buildingStoneCost(s);
          const availableStone = (currentResources.stone) + (delta.stone ?? 0);
          if (availableStone < stoneCost) break; // pas assez de pierre

          for (let dr = 0; dr < s; dr++) {
            for (let dc = 0; dc < s; dc++) {
              const isAnchor = dr === 0 && dc === 0;
              updatedCells.push({
                row: candidate.row + dr,
                col: candidate.col + dc,
                cellType: type,
                terrainType:
                  grid[candidate.row + dr]?.[candidate.col + dc]?.terrainType ??
                  2,
                elevation:
                  grid[candidate.row + dr]?.[candidate.col + dc]?.elevation ??
                  0,
                buildingSize: isAnchor ? s : 0,
                growProgress: 0,
                cellAge: 0,
              });
            }
          }
          delta.stone! -= stoneCost;
          spawned++;
          break;
        }
      }
    }

    // Update ages for non-spawned candidates
    for (const c of candidates) {
      const wasSpawned = updatedCells.some(
        (u) => u.row === c.row && u.col === c.col,
      );
      if (!wasSpawned) updatedCells.push(c);
    }

    // Forest regrowth
    for (const cell of cells) {
      if (
        cell.cellType === CellType.CLEAR &&
        cell.terrainType === (CellType.FOREST as unknown as number) &&
        !hasRoadNearby(grid, cell.row, cell.col, 5, config) &&
        Math.random() < 0.006
      ) {
        updatedCells.push({ ...cell, cellType: CellType.FOREST });
      }
    }

    return { updatedCells, resourceDelta: delta };
  },
};

function buildGrid(
  cells: MapCell[],
  config: { cols: number; rows: number },
): (MapCell | undefined)[][] {
  const grid: (MapCell | undefined)[][] = Array.from(
    { length: config.rows },
    () => new Array(config.cols).fill(undefined),
  );
  for (const cell of cells) {
    grid[cell.row][cell.col] = cell;
  }
  return grid;
}
