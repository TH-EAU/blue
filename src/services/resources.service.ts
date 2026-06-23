import { getDb } from "../db/client";
import type { Resources, ResourceDelta } from "../types";

export const resourcesService = {
  async get(gameId: string): Promise<Resources> {
    const db = await getDb();
    const row = await db.get("resources", gameId);
    if (!row) throw new Error(`Resources for game ${gameId} not found`);
    const { gameId: _id, ...resources } = row;
    return resources;
  },

  async update(gameId: string, delta: ResourceDelta): Promise<Resources> {
    const db = await getDb();
    const row = await db.get("resources", gameId);
    if (!row) throw new Error(`Resources for game ${gameId} not found`);
    const updated = {
      ...row,
      gold: Math.min(99999, Math.max(0, row.gold + (delta.gold ?? 0))),
      food: Math.min(9999, Math.max(0, row.food + (delta.food ?? 0))),
      wood: Math.min(9999, Math.max(0, row.wood + (delta.wood ?? 0))),
      stone: Math.min(9999, Math.max(0, row.stone + (delta.stone ?? 0))),
      population: Math.max(0, row.population + (delta.population ?? 0)),
    };
    await db.put("resources", updated);
    const { gameId: _id, ...resources } = updated;
    return resources;
  },

  async set(gameId: string, resources: Resources): Promise<void> {
    const db = await getDb();
    await db.put("resources", { gameId, ...resources });
  },
};
