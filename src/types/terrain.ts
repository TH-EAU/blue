export const TerrainType = {
  WATER: 0,
  BEACH: 1,
  CLEAR: 2,
  FOREST: 3,
  CLIFF: 4,
} as const;
export type TerrainType = (typeof TerrainType)[keyof typeof TerrainType];

export const CellType = {
  ...TerrainType,
  ROAD: 5,
  FARM: 6,
  QUARRY: 7,
  HOUSE: 8,
  SHOP: 9,
  SCHOOL: 10,
} as const;
export type CellType = (typeof CellType)[keyof typeof CellType];
