import { getDb } from "../db/client";
import type { MapCell } from "../types";

export const mapService = {
  async getAllCells(gameId: string): Promise<MapCell[]> {
    const db = await getDb();
    const row = await db.get("mapData", gameId);
    if (!row) return [];
    return JSON.parse(row.cells) as MapCell[];
  },

  async getCell(
    gameId: string,
    row: number,
    col: number,
  ): Promise<MapCell | undefined> {
    const cells = await mapService.getAllCells(gameId);
    return cells.find((c) => c.row === row && c.col === col);
  },

  async putCell(gameId: string, cell: MapCell): Promise<void> {
    return mapService.putCells(gameId, [cell]);
  },

  async putCells(gameId: string, cells: MapCell[]): Promise<void> {
    const db = await getDb();
    const existing = await db.get("mapData", gameId);

    if (!existing) {
      // Première écriture : stocker directement
      await db.put("mapData", { gameId, cells: JSON.stringify(cells) });
      return;
    }

    // Patch : lire le blob, remplacer les cellules modifiées, réécrire
    const all = JSON.parse(existing.cells) as MapCell[];
    const patchMap = new Map(cells.map((c) => [`${c.row}-${c.col}`, c]));
    const patched = all.map((c) => patchMap.get(`${c.row}-${c.col}`) ?? c);
    await db.put("mapData", { gameId, cells: JSON.stringify(patched) });
  },

  async deleteAllCells(gameId: string): Promise<void> {
    const db = await getDb();
    await db.delete("mapData", gameId);
  },
};
