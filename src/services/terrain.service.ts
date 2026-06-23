import { fbm } from "../engine/noise";
import { TerrainType, CellType } from "../types/terrain";
import type { MapCell, GameConfig } from "../types";

export const terrainService = {
  generateIsland(config: GameConfig): MapCell[] {
    const { cols, rows, seed } = config;
    const cx = cols / 2;
    const cy = rows / 2;
    const rx = cols * 0.36;
    const ry = rows * 0.36;
    const cells: MapCell[] = [];

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const dx = (col - cx) / rx;
        const dy = (row - cy) / ry;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const h = fbm(col, row, seed) * 1.3 - dist * dist * 0.9;

        let terrainType: (typeof TerrainType)[keyof typeof TerrainType];
        if (h < 0) terrainType = TerrainType.WATER;
        else if (h < 0.07) terrainType = TerrainType.BEACH;
        else if (h > 0.72) terrainType = TerrainType.CLIFF;
        else if (Math.random() < 0.7) terrainType = TerrainType.FOREST;
        else terrainType = TerrainType.CLEAR;

        cells.push({
          row,
          col,
          cellType:
            terrainType as unknown as (typeof CellType)[keyof typeof CellType],
          terrainType,
          elevation: h,
          buildingSize: 1,
          growProgress: 0,
          cellAge: 0,
        });
      }
    }
    return cells;
  },
};
