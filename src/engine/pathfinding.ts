import type { MapCell } from "../types";
import { CellType } from "../types/terrain";

type Grid = (MapCell | undefined)[][];
type Config = { rows: number; cols: number };

export function neighbors4(
  row: number,
  col: number,
  config: Config,
): Array<{ row: number; col: number }> {
  return (
    [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ] as const
  )
    .map(([dr, dc]) => ({ row: row + dr, col: col + dc }))
    .filter(
      (p) =>
        p.row >= 0 && p.row < config.rows && p.col >= 0 && p.col < config.cols,
    );
}

export function neighbors8(
  row: number,
  col: number,
  config: Config,
): Array<{ row: number; col: number }> {
  const result: Array<{ row: number; col: number }> = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = row + dr;
      const nc = col + dc;
      if (nr >= 0 && nr < config.rows && nc >= 0 && nc < config.cols) {
        result.push({ row: nr, col: nc });
      }
    }
  }
  return result;
}

export function isAdjacentRoad(
  grid: Grid,
  row: number,
  col: number,
  config: Config,
): boolean {
  return neighbors4(row, col, config).some(
    (p) => grid[p.row]?.[p.col]?.cellType === CellType.ROAD,
  );
}

export function hasRoadNearby(
  grid: Grid,
  row: number,
  col: number,
  range: number,
  config: Config,
): boolean {
  for (let dr = -range; dr <= range; dr++) {
    for (let dc = -range; dc <= range; dc++) {
      const nr = row + dr;
      const nc = col + dc;
      if (nr >= 0 && nr < config.rows && nc >= 0 && nc < config.cols) {
        if (grid[nr]?.[nc]?.cellType === CellType.ROAD) return true;
      }
    }
  }
  return false;
}

export function forestNearby(
  grid: Grid,
  row: number,
  col: number,
  range: number,
  config: Config,
): number {
  let count = 0;
  for (let dr = -range; dr <= range; dr++) {
    for (let dc = -range; dc <= range; dc++) {
      const nr = row + dr;
      const nc = col + dc;
      if (nr >= 0 && nr < config.rows && nc >= 0 && nc < config.cols) {
        if (grid[nr]?.[nc]?.cellType === CellType.FOREST) count++;
      }
    }
  }
  return count;
}

export function blockFree(
  grid: Grid,
  row: number,
  col: number,
  size: number,
  config: Config,
): boolean {
  if (row + size > config.rows || col + size > config.cols) return false;
  for (let dr = 0; dr < size; dr++) {
    for (let dc = 0; dc < size; dc++) {
      const cell = grid[row + dr]?.[col + dc];
      if (!cell) return false;
      const { cellType } = cell;
      if (
        cellType === CellType.WATER ||
        cellType === CellType.ROAD ||
        cellType === CellType.HOUSE ||
        cellType === CellType.SHOP ||
        cellType === CellType.SCHOOL ||
        cellType === CellType.FARM ||
        cellType === CellType.QUARRY ||
        cellType === CellType.CLIFF
      )
        return false;
    }
  }
  return true;
}

/**
 * Vérifie si la carrière (row, col) est connectée à au moins une maison
 * via le réseau routier adjacent (BFS sur les routes).
 */
export function isConnectedToHouse(
  grid: Grid,
  row: number,
  col: number,
  roadRange: number,
  config: Config,
): boolean {
  const visited = new Set<string>();
  const queue: Array<{ row: number; col: number }> = [];

  // Initialiser la file avec toutes les routes dans la portée de la carrière
  for (let dr = -roadRange; dr <= roadRange; dr++) {
    for (let dc = -roadRange; dc <= roadRange; dc++) {
      const nr = row + dr;
      const nc = col + dc;
      if (nr >= 0 && nr < config.rows && nc >= 0 && nc < config.cols) {
        if (grid[nr]?.[nc]?.cellType === CellType.ROAD) {
          const key = `${nr}-${nc}`;
          if (!visited.has(key)) {
            visited.add(key);
            queue.push({ row: nr, col: nc });
          }
        }
      }
    }
  }

  // BFS : parcourir le réseau routier et chercher une maison adjacente
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const n of neighbors4(current.row, current.col, config)) {
      const cell = grid[n.row]?.[n.col];
      if (!cell) continue;
      if (cell.cellType === CellType.HOUSE && cell.buildingSize > 0) return true;
      if (cell.cellType === CellType.ROAD) {
        const key = `${n.row}-${n.col}`;
        if (!visited.has(key)) {
          visited.add(key);
          queue.push(n);
        }
      }
    }
  }

  return false;
}

export function blockAdjacentRoad(
  grid: Grid,
  row: number,
  col: number,
  size: number,
  config: Config,
): boolean {
  for (let dr = 0; dr < size; dr++) {
    for (let dc = 0; dc < size; dc++) {
      if (isAdjacentRoad(grid, row + dr, col + dc, config)) return true;
    }
  }
  return false;
}
