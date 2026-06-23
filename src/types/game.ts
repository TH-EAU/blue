import type { CellType, TerrainType } from "./terrain";

export interface MapCell {
  row: number;
  col: number;
  /** Type actuel de la cellule (peut différer du terrain si construit dessus) */
  cellType: CellType;
  /** Type de terrain d'origine (ne change jamais) */
  terrainType: TerrainType;
  /** Élévation [-1..1], négative = sous l'eau */
  elevation: number;
  /** Taille du bâtiment si bâtiment (ancre top-left), sinon 1 */
  buildingSize: number;
  /** Progression de croissance 0..1 */
  growProgress: number;
  /** Âge de la cellule (tours d'éligibilité à l'urbanisation) */
  cellAge: number;
}

export interface GameConfig {
  cols: number;
  rows: number;
  cellSize: number;
  seed: number;
  tickIntervalMs: number;
}

export interface GameState {
  id: string;
  config: GameConfig;
  turn: number;
  createdAt: number;
  updatedAt: number;
}

export type ViewMode = "color" | "topo";
export type ToolType = "pan" | "road" | "clear" | "farm" | "quarry" | "demolish";
