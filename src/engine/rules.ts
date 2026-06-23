import type { MapCell } from "../types";
import { CellType, TerrainType } from "../types/terrain";

export function getRoadCost(cell: MapCell): number {
  if (cell.terrainType === TerrainType.WATER) return 40;
  if (cell.terrainType === TerrainType.CLIFF) return 25;
  if (cell.elevation > 0.5) return 14;
  if (cell.elevation > 0.25) return 9;
  return 5;
}

export function canPlaceRoad(cell: MapCell): { ok: boolean; reason?: string } {
  if (cell.cellType === CellType.ROAD)
    return { ok: false, reason: "Déjà une route" };
  if (
    cell.cellType === CellType.HOUSE ||
    cell.cellType === CellType.SHOP ||
    cell.cellType === CellType.SCHOOL
  )
    return { ok: false, reason: "Bâtiment présent" };
  if (cell.terrainType === TerrainType.CLIFF)
    return { ok: false, reason: "Route impossible sur une falaise" };
  if (cell.elevation < -0.15) return { ok: false, reason: "Trop profond" };
  return { ok: true };
}

export function canPlaceFarm(cell: MapCell): { ok: boolean; reason?: string } {
  if (cell.cellType !== CellType.CLEAR && cell.cellType !== CellType.BEACH)
    return { ok: false, reason: "Sol libre requis (défricher d'abord)" };
  return { ok: true };
}

export function canPlaceQuarry(
  cell: MapCell,
  hasNearbyRoad: boolean,
): { ok: boolean; reason?: string } {
  if (cell.terrainType !== TerrainType.CLIFF)
    return { ok: false, reason: "Carrière uniquement sur falaise" };
  if (!hasNearbyRoad) return { ok: false, reason: "Route requise à proximité" };
  return { ok: true };
}

export function canDeforest(cell: MapCell): { ok: boolean; reason?: string } {
  if (cell.cellType !== CellType.FOREST)
    return { ok: false, reason: "Forêt seulement" };
  return { ok: true };
}

export const TOOL_COSTS = {
  farm: { wood: 5 },
  quarry: { wood: 8 },
} as const;

export const DEFOREST_YIELD = { wood: 2 };
