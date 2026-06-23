import { openDB } from "idb";
import type { IsleDB } from "./schema";
import { DB_NAME, DB_VERSION } from "./schema";

let dbPromise: ReturnType<typeof openDB<IsleDB>> | null = null;

export function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<IsleDB>(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion) {
        // v1 : games + resources + mapCells (ancien schéma)
        if (oldVersion < 1) {
          const games = db.createObjectStore("games", { keyPath: "id" });
          games.createIndex("by-updated", "updatedAt");
          db.createObjectStore("resources", { keyPath: "gameId" });
        }

        // v2 : remplace mapCells (7500 records) par mapData (1 blob JSON)
        if (oldVersion < 2) {
          const storeNames = Array.from(db.objectStoreNames as ArrayLike<string>);
          if (storeNames.includes("mapCells")) {
            db.deleteObjectStore("mapCells" as never);
          }
          if (!storeNames.includes("mapData")) {
            db.createObjectStore("mapData", { keyPath: "gameId" });
          }
        }
      },
    });
  }
  return dbPromise;
}
