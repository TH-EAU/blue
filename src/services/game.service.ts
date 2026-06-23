import { v4 as uuid } from "uuid";
import { getDb } from "../db/client";
import type { GameState, GameConfig, Resources } from "../types";

const DEFAULT_RESOURCES: Resources = {
  gold: 200,
  food: 0,
  wood: 0,
  stone: 0,
  population: 0,
};

export const gameService = {
  async create(config: GameConfig): Promise<GameState> {
    const db = await getDb();
    const game: GameState = {
      id: uuid(),
      config,
      turn: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await db.put("games", game);
    await db.put("resources", { gameId: game.id, ...DEFAULT_RESOURCES });
    return game;
  },

  async get(gameId: string): Promise<GameState | undefined> {
    const db = await getDb();
    return db.get("games", gameId);
  },

  async updateTurn(gameId: string, turn: number): Promise<void> {
    const db = await getDb();
    const game = await db.get("games", gameId);
    if (!game) throw new Error(`Game ${gameId} not found`);
    await db.put("games", { ...game, turn, updatedAt: Date.now() });
  },

  async delete(gameId: string): Promise<void> {
    const db = await getDb();
    const tx = db.transaction(["games", "resources", "mapData"], "readwrite");
    await tx.objectStore("games").delete(gameId);
    await tx.objectStore("resources").delete(gameId);
    await tx.objectStore("mapData").delete(gameId);
    await tx.done;
  },

  async list(): Promise<GameState[]> {
    const db = await getDb();
    return db.getAllFromIndex("games", "by-updated");
  },
};
