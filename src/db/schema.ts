import type { DBSchema } from "idb";
import type { GameState, Resources } from "../types";

export interface IsleDB extends DBSchema {
  games: {
    key: string; // gameId (uuid)
    value: GameState;
    indexes: { "by-updated": number };
  };
  resources: {
    key: string; // gameId
    value: Resources & { gameId: string };
  };
  mapData: {
    key: string; // gameId
    value: { gameId: string; cells: string }; // cells = JSON.stringify(MapCell[])
  };
}

export const DB_NAME = "isle-urbanisation";
export const DB_VERSION = 2;
