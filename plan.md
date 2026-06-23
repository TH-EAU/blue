# Île Urbanisation — Spécification complète pour Claude Code

## 1. Vue d'ensemble du jeu

### Concept

Jeu de gestion / simulation sur grille pixel art. Le joueur urbanise une île générée procéduralement en construisant des routes et en gérant les ressources naturelles. Les bâtiments apparaissent spontanément autour des routes selon des règles d'émergence.

### Boucle de gameplay

1. Le joueur pose des routes (coût en or, variable selon le terrain)
2. Les bâtiments (maisons, commerces, écoles) émergent progressivement le long des routes
3. Les bâtiments produisent de l'or et consomment de la nourriture
4. Le joueur défriches la forêt pour obtenir du bois, crée des champs (nourriture) et des carrières (pierre)
5. La fertilité des champs dépend de la proximité des forêts (bonus)
6. Les carrières nécessitent une route à proximité pour être efficaces

---

## 2. Architecture technique

### Stack

- **Framework** : React 18 + TypeScript
- **Build** : Vite
- **UI Components** : Mantine v7
- **State serveur/cache** : TanStack Query (react-query) v5
- **Persistance** : IndexedDB via `idb` (wrapper typé)
- **Rendu jeu** : Canvas 2D (pas de lib tierce — pixel art natif)
- **State UI** : Zustand (léger, pour l'état de la session courante non persisté)

### Principe de séparation

- **IndexedDB** = source de vérité pour tout ce qui doit persister (état de la carte, ressources du joueur, configuration de la partie)
- **react-query** = couche de cache + synchronisation entre IndexedDB et les composants React
- **Canvas** = rendu pur, sans état React interne — il lit depuis le store Zustand et re-render à la demande
- **Zustand** = état de session (outil sélectionné, vue active, position du pan, bâtiments en cours d'animation)

---

## 3. Structure des fichiers

```
src/
├── main.tsx
├── App.tsx
│
├── db/
│   ├── schema.ts          # Définitions des stores IndexedDB + types
│   ├── client.ts          # Instance idb singleton
│   └── migrations.ts      # Versioning du schéma
│
├── types/
│   ├── terrain.ts         # TerrainType, CellType, BiomeType
│   ├── resources.ts       # Resources, ResourceDelta
│   ├── building.ts        # BuildingType, BuildingCell
│   ├── game.ts            # GameState, GameConfig, Turn
│   └── index.ts           # Re-exports
│
├── services/
│   ├── terrain.service.ts      # Génération de l'île (noise, fbm)
│   ├── game.service.ts         # CRUD GameState dans IndexedDB
│   ├── resources.service.ts    # CRUD Resources dans IndexedDB
│   ├── map.service.ts          # CRUD cellules de la carte
│   └── simulation.service.ts   # Logique de tick (production, émergence)
│
├── queries/
│   ├── keys.ts            # Key factories react-query
│   ├── game.queries.ts    # useGame, useCreateGame, useDeleteGame
│   ├── resources.queries.ts  # useResources, useUpdateResources
│   └── map.queries.ts     # useMapCells, useUpdateCell, useUpdateCells
│
├── hooks/
│   ├── useGameLoop.ts     # Tick engine (requestAnimationFrame + intervalle)
│   ├── useCanvas.ts       # Ref canvas + drawFrame
│   ├── usePan.ts          # Gestion pan touch/mouse
│   ├── useTool.ts         # Outil sélectionné + application sur cellule
│   └── useSimulation.ts   # Orchestration du tick de simulation
│
├── store/
│   └── session.store.ts   # Zustand : outil, vue, pan, animations
│
├── engine/
│   ├── noise.ts           # Fonctions noise2d, smoothNoise, fbm
│   ├── generator.ts       # Génération de l'île complète
│   ├── renderer.ts        # drawCell, drawBuilding, drawTopo, draw (canvas)
│   ├── rules.ts           # Règles atomiques : propagation, production, émergence
│   └── pathfinding.ts     # hasRoadNearby, isAdjacentRoad, blockFree, blockAdjRoad
│
├── components/
│   ├── GameCanvas.tsx     # Canvas principal + overlay pan
│   ├── HUD.tsx            # Barre de ressources (Mantine)
│   ├── Toolbar.tsx        # Outils de construction (Mantine SegmentedControl / buttons)
│   ├── Controls.tsx       # Play/Pause/Step/Reset/ViewToggle
│   ├── Legend.tsx         # Légende des couleurs
│   └── GameLayout.tsx     # Layout racine
│
└── pages/
    └── GamePage.tsx       # Page unique
```

---

## 4. Types TypeScript

### `src/types/terrain.ts`

```typescript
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
```

### `src/types/resources.ts`

```typescript
export interface Resources {
  gold: number;
  food: number;
  wood: number;
  stone: number;
  population: number;
}

export interface ResourceDelta {
  gold?: number;
  food?: number;
  wood?: number;
  stone?: number;
  population?: number;
}
```

### `src/types/building.ts`

```typescript
export const BuildingType = {
  HOUSE: 8,
  SHOP: 9,
  SCHOOL: 10,
} as const;
export type BuildingType = (typeof BuildingType)[keyof typeof BuildingType];

export interface BuildingCell {
  row: number;
  col: number;
  type: BuildingType;
  /** Taille en cellules (1, 2 ou 3). 0 = sous-cellule d'un bâtiment multi-case */
  size: number;
  /** Progression de l'animation de construction, 0..1 */
  growProgress: number;
  /** Âge en tours depuis apparition */
  age: number;
}
```

### `src/types/game.ts`

```typescript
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
export type ToolType = "road" | "clear" | "farm" | "quarry" | "demolish";
```

---

## 5. IndexedDB — Schéma

### `src/db/schema.ts`

```typescript
import type { DBSchema } from "idb";
import type { MapCell, GameState, Resources } from "../types";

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
  mapCells: {
    key: [string, number, number]; // [gameId, row, col]
    value: MapCell & { gameId: string };
    indexes: {
      "by-game": string;
      "by-game-row": [string, number];
    };
  };
}

export const DB_NAME = "isle-urbanisation";
export const DB_VERSION = 1;
```

### `src/db/client.ts`

```typescript
import { openDB } from "idb";
import type { IsleDB } from "./schema";
import { DB_NAME, DB_VERSION } from "./schema";

let dbPromise: ReturnType<typeof openDB<IsleDB>> | null = null;

export function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<IsleDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        // games store
        if (!db.objectStoreNames.contains("games")) {
          const games = db.createObjectStore("games", { keyPath: "id" });
          games.createIndex("by-updated", "updatedAt");
        }
        // resources store
        if (!db.objectStoreNames.contains("resources")) {
          db.createObjectStore("resources", { keyPath: "gameId" });
        }
        // mapCells store
        if (!db.objectStoreNames.contains("mapCells")) {
          const cells = db.createObjectStore("mapCells", {
            keyPath: ["gameId", "row", "col"],
          });
          cells.createIndex("by-game", "gameId");
          cells.createIndex("by-game-row", ["gameId", "row"]);
        }
      },
    });
  }
  return dbPromise;
}
```

### `src/db/migrations.ts`

```typescript
// Pour les futures versions du schéma.
// La logique de migration va dans le callback `upgrade` de openDB.
// Version actuelle : 1
// Exemple pour une future version 2 :
//
// upgrade(db, oldVersion, newVersion, transaction) {
//   if (oldVersion < 2) {
//     // Ajouter un champ à resources, etc.
//   }
// }
export {};
```

---

## 6. Services

### `src/services/game.service.ts`

```typescript
import { v4 as uuid } from "uuid";
import { getDb } from "../db/client";
import type { GameState, GameConfig, Resources } from "../types";

const DEFAULT_RESOURCES: Omit<Resources, "population"> & {
  population: number;
} = {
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
    const tx = db.transaction(["games", "resources", "mapCells"], "readwrite");
    await tx.objectStore("games").delete(gameId);
    await tx.objectStore("resources").delete(gameId);
    const cellIndex = tx.objectStore("mapCells").index("by-game");
    const keys = await cellIndex.getAllKeys(gameId);
    await Promise.all(keys.map((k) => tx.objectStore("mapCells").delete(k)));
    await tx.done;
  },

  async list(): Promise<GameState[]> {
    const db = await getDb();
    return db.getAllFromIndex("games", "by-updated");
  },
};
```

### `src/services/resources.service.ts`

```typescript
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
```

### `src/services/map.service.ts`

```typescript
import { getDb } from "../db/client";
import type { MapCell } from "../types";

export const mapService = {
  async getAllCells(gameId: string): Promise<MapCell[]> {
    const db = await getDb();
    const rows = await db.getAllFromIndex("mapCells", "by-game", gameId);
    return rows.map(({ gameId: _id, ...cell }) => cell);
  },

  async getCell(
    gameId: string,
    row: number,
    col: number,
  ): Promise<MapCell | undefined> {
    const db = await getDb();
    const result = await db.get("mapCells", [gameId, row, col]);
    if (!result) return undefined;
    const { gameId: _id, ...cell } = result;
    return cell;
  },

  async putCell(gameId: string, cell: MapCell): Promise<void> {
    const db = await getDb();
    await db.put("mapCells", { gameId, ...cell });
  },

  async putCells(gameId: string, cells: MapCell[]): Promise<void> {
    const db = await getDb();
    const tx = db.transaction("mapCells", "readwrite");
    await Promise.all(cells.map((cell) => tx.store.put({ gameId, ...cell })));
    await tx.done;
  },

  async deleteAllCells(gameId: string): Promise<void> {
    const db = await getDb();
    const tx = db.transaction("mapCells", "readwrite");
    const index = tx.store.index("by-game");
    const keys = await index.getAllKeys(gameId);
    await Promise.all(keys.map((k) => tx.store.delete(k)));
    await tx.done;
  },
};
```

### `src/services/terrain.service.ts`

```typescript
import { noise2d, fbm } from "../engine/noise";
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
```

### `src/services/simulation.service.ts`

```typescript
import type { MapCell, Resources } from "../types";
import { CellType } from "../types/terrain";
import {
  isAdjacentRoad,
  hasRoadNearby,
  forestNearby,
  blockFree,
  blockAdjacentRoad,
} from "../engine/pathfinding";
import { getRoadCost } from "../engine/rules";

export interface SimulationResult {
  updatedCells: MapCell[];
  resourceDelta: Partial<Resources>;
}

export const simulationService = {
  tick(
    cells: MapCell[],
    config: { cols: number; rows: number },
  ): SimulationResult {
    const grid = buildGrid(cells, config);
    const updatedCells: MapCell[] = [];
    const delta: Partial<Resources> = {
      gold: 0,
      food: 0,
      stone: 0,
      population: 0,
    };

    let houses = 0,
      shops = 0,
      schools = 0;

    // Production pass
    for (const cell of cells) {
      const { row, col, cellType, buildingSize } = cell;
      if (cellType === CellType.FARM) {
        const fb = Math.min(forestNearby(grid, row, col, 6, config), 30) / 30;
        delta.food! += 0.25 + fb * 0.5;
      }
      if (
        cellType === CellType.QUARRY &&
        hasRoadNearby(grid, row, col, 3, config)
      ) {
        delta.stone! += 0.4;
      }
      if (cellType === CellType.HOUSE && buildingSize > 0) {
        delta.gold! += 0.3 * buildingSize;
        houses++;
      }
      if (cellType === CellType.SHOP && buildingSize > 0) {
        delta.gold! += 0.7 * buildingSize;
        shops++;
      }
      if (cellType === CellType.SCHOOL && buildingSize > 0) {
        delta.gold! += 0.2 * buildingSize;
        schools++;
      }
    }
    delta.population = houses;

    // Grow animation pass
    for (const cell of cells) {
      if (
        (cell.cellType === CellType.HOUSE ||
          cell.cellType === CellType.SHOP ||
          cell.cellType === CellType.SCHOOL) &&
        cell.buildingSize > 0 &&
        cell.growProgress < 1
      ) {
        updatedCells.push({
          ...cell,
          growProgress: Math.min(
            1,
            cell.growProgress + 0.08 + Math.random() * 0.06,
          ),
        });
      }
    }

    // Urbanism emergence pass
    const candidates = cells
      .filter(
        (c) =>
          (c.cellType === CellType.CLEAR || c.cellType === CellType.BEACH) &&
          isAdjacentRoad(grid, c.row, c.col, config),
      )
      .map((c) => ({ ...c, cellAge: c.cellAge + 1 }));

    // Probabilité progressive selon l'âge
    const eligible = candidates.filter((c) => {
      const prob = Math.max(0, (c.cellAge - 8) / 180) * 0.6;
      return Math.random() < prob;
    });

    // Shuffle
    for (let i = eligible.length - 1; i > 0; i--) {
      const j = (Math.random() * i) | 0;
      [eligible[i], eligible[j]] = [eligible[j], eligible[i]];
    }

    let spawned = 0;
    for (const candidate of eligible) {
      if (spawned >= 2) break;
      if ((delta.food ?? 0) < -0.5) break; // pas assez de nourriture

      let type:
        | typeof CellType.HOUSE
        | typeof CellType.SHOP
        | typeof CellType.SCHOOL = CellType.HOUSE;
      const roll = Math.random();
      if (shops < Math.floor(houses / 4) && houses > 3 && roll < 0.25)
        type = CellType.SHOP;
      else if (schools < Math.floor(houses / 6) && houses > 6 && roll < 0.12)
        type = CellType.SCHOOL;

      const sr = Math.random();
      let size = 1;
      if (sr < 0.08 && type === CellType.HOUSE) size = 3;
      else if (sr < 0.28) size = 2;

      for (let s = size; s >= 1; s--) {
        if (
          blockFree(grid, candidate.row, candidate.col, s, config) &&
          blockAdjacentRoad(grid, candidate.row, candidate.col, s, config)
        ) {
          // Place building (all sub-cells)
          for (let dr = 0; dr < s; dr++) {
            for (let dc = 0; dc < s; dc++) {
              const isAnchor = dr === 0 && dc === 0;
              updatedCells.push({
                row: candidate.row + dr,
                col: candidate.col + dc,
                cellType: type,
                terrainType:
                  grid[candidate.row + dr]?.[candidate.col + dc]?.terrainType ??
                  2,
                elevation:
                  grid[candidate.row + dr]?.[candidate.col + dc]?.elevation ??
                  0,
                buildingSize: isAnchor ? s : 0,
                growProgress: 0,
                cellAge: 0,
              });
            }
          }
          delta.food! -= 0.2 * s;
          spawned++;
          break;
        }
      }
    }

    // Update ages for non-spawned candidates
    for (const c of candidates) {
      const wasSpawned = updatedCells.some(
        (u) => u.row === c.row && u.col === c.col,
      );
      if (!wasSpawned) updatedCells.push(c);
    }

    // Forest regrowth
    for (const cell of cells) {
      if (
        cell.cellType === CellType.CLEAR &&
        cell.terrainType === (CellType.FOREST as unknown as number) &&
        !hasRoadNearby(grid, cell.row, cell.col, 5, config) &&
        Math.random() < 0.006
      ) {
        updatedCells.push({ ...cell, cellType: CellType.FOREST });
      }
    }

    return { updatedCells, resourceDelta: delta };
  },
};

// Utilitaire interne
function buildGrid(
  cells: MapCell[],
  config: { cols: number; rows: number },
): (MapCell | undefined)[][] {
  const grid: (MapCell | undefined)[][] = Array.from(
    { length: config.rows },
    () => new Array(config.cols).fill(undefined),
  );
  for (const cell of cells) {
    grid[cell.row][cell.col] = cell;
  }
  return grid;
}
```

---

## 7. Engine

### `src/engine/noise.ts`

```typescript
export function noise2d(x: number, y: number, seed: number): number {
  let h = seed ^ (x * 374761393) ^ (y * 668265263);
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) & 0xffff) / 0xffff;
}

export function smoothNoise(
  x: number,
  y: number,
  scale: number,
  seed: number,
): number {
  const fx = x / scale;
  const fy = y / scale;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const tx = fx - ix;
  const ty = fy - iy;
  const smooth = (t: number) => (3 - 2 * t) * t * t;
  const sx = smooth(tx);
  const sy = smooth(ty);
  const a = noise2d(ix, iy, seed);
  const b = noise2d(ix + 1, iy, seed);
  const c = noise2d(ix, iy + 1, seed);
  const d = noise2d(ix + 1, iy + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (d - b - c + a) * sx * sy;
}

export function fbm(x: number, y: number, seed: number): number {
  let value = 0;
  let amplitude = 1;
  let total = 0;
  let scale = 45;
  for (let i = 0; i < 6; i++) {
    value += smoothNoise(x, y, scale, seed + i * 137) * amplitude;
    total += amplitude;
    amplitude *= 0.5;
    scale *= 0.5;
  }
  return value / total;
}
```

### `src/engine/pathfinding.ts`

```typescript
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
```

### `src/engine/rules.ts`

```typescript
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
```

### `src/engine/renderer.ts`

```typescript
import type { MapCell } from "../types";
import { CellType, TerrainType } from "../types/terrain";
import type { ViewMode } from "../types/game";

const BASE_COLORS: Record<number, [number, number, number]> = {
  [CellType.WATER]: [26, 106, 191],
  [CellType.BEACH]: [200, 185, 122],
  [CellType.CLEAR]: [143, 188, 90],
  [CellType.FOREST]: [60, 140, 70],
  [CellType.CLIFF]: [136, 136, 136],
  [CellType.ROAD]: [176, 128, 96],
  [CellType.FARM]: [212, 168, 67],
  [CellType.QUARRY]: [102, 102, 102],
  [CellType.HOUSE]: [232, 200, 138],
  [CellType.SHOP]: [200, 144, 192],
  [CellType.SCHOOL]: [144, 176, 216],
};

export function drawCell(
  ctx: CanvasRenderingContext2D,
  cell: MapCell,
  cellSize: number,
  viewMode: ViewMode,
): void {
  if (viewMode === "topo") {
    drawTopoCell(ctx, cell, cellSize);
    return;
  }

  const { row, col, cellType, buildingSize, growProgress, elevation } = cell;
  const x = col * cellSize;
  const y = row * cellSize;
  const cs = cellSize;

  // Skip sub-cells of multi-cell buildings
  if (
    (cellType === CellType.HOUSE ||
      cellType === CellType.SHOP ||
      cellType === CellType.SCHOOL) &&
    buildingSize === 0
  )
    return;

  if (
    cellType === CellType.HOUSE ||
    cellType === CellType.SHOP ||
    cellType === CellType.SCHOOL
  ) {
    drawBuilding(ctx, cell, cellSize, growProgress);
    return;
  }

  let [r, g, b] = BASE_COLORS[cellType] ?? [80, 80, 80];

  if (cellType !== CellType.WATER && cellType !== CellType.ROAD) {
    const shade = Math.max(0, Math.min(0.38, (elevation - 0.05) * 0.55));
    r = Math.round(r * (1 - shade));
    g = Math.round(g * (1 - shade));
    b = Math.round(b * (1 - shade));
  }

  if (cellType === CellType.WATER) {
    const depth = Math.max(0, Math.min(1, -elevation * 2));
    r = Math.round(26 * (1 - depth * 0.4));
    g = Math.round(106 * (1 - depth * 0.3));
    b = Math.round(191 * (1 - depth * 0.2));
  }

  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(x, y, cs, cs);

  // Texture overlays
  if (cellType === CellType.FOREST) {
    ctx.fillStyle = "rgba(0,50,0,0.2)";
    ctx.beginPath();
    ctx.arc(x + cs / 2, y + cs / 2, cs * 0.38, 0, Math.PI * 2);
    ctx.fill();
  }
  if (cellType === CellType.ROAD) {
    ctx.fillStyle = "rgba(0,0,0,0.12)";
    ctx.fillRect(x, y + cs / 2 - 1, cs, 2);
    ctx.fillRect(x + cs / 2 - 1, y, 2, cs);
  }
  if (cellType === CellType.FARM) {
    ctx.fillStyle = "rgba(0,80,0,0.18)";
    for (let i = 2; i < cs - 1; i += 3) ctx.fillRect(x, y + i, cs, 1);
  }
  if (cellType === CellType.QUARRY) {
    ctx.fillStyle = "rgba(255,255,255,0.15)";
    ctx.fillRect(x + 2, y + 2, cs - 4, 2);
    ctx.fillRect(x + 2, y + cs - 4, cs - 4, 2);
  }
}

function drawBuilding(
  ctx: CanvasRenderingContext2D,
  cell: MapCell,
  cs: number,
  grow: number,
): void {
  const { row, col, cellType, buildingSize } = cell;
  const x = col * cs;
  const y = row * cs;
  const sz = buildingSize;
  const w = sz * cs;
  const h = sz * cs;
  const gf = Math.min(1, grow);
  const ox = Math.floor((w * (1 - gf)) / 2);
  const oy = Math.floor((h * (1 - gf)) / 2);
  const rw = Math.max(2, Math.floor(w * gf));
  const rh = Math.max(2, Math.floor(h * gf));

  let base: [number, number, number];
  let roof: [number, number, number];
  let win: [number, number, number];

  if (cellType === CellType.HOUSE) {
    base = [232, 200, 138];
    roof = [170, 90, 60];
    win = [140, 70, 40];
  } else if (cellType === CellType.SHOP) {
    base = [200, 144, 192];
    roof = [130, 70, 145];
    win = [90, 40, 110];
  } else {
    base = [144, 176, 216];
    roof = [70, 100, 165];
    win = [50, 80, 145];
  }

  ctx.fillStyle = `rgb(${base})`;
  ctx.fillRect(x + ox, y + oy, rw, rh);
  if (gf > 0.5) {
    ctx.fillStyle = `rgb(${roof})`;
    ctx.fillRect(x + ox, y + oy, rw, Math.ceil(rh * 0.35));
    ctx.fillStyle = "rgba(0,0,0,0.12)";
    ctx.fillRect(x + ox + rw - 2, y + oy, 2, rh);
    ctx.fillRect(x + ox, y + oy + rh - 2, rw, 2);
  }
  if (gf > 0.8 && sz >= 2) {
    ctx.fillStyle = `rgb(${win})`;
    ctx.fillRect(x + ox + 2, y + oy + Math.ceil(rh * 0.42), 3, 3);
    if (sz >= 3)
      ctx.fillRect(x + ox + rw - 5, y + oy + Math.ceil(rh * 0.42), 3, 3);
    const dw = Math.max(2, Math.floor(rw * 0.2));
    const dh = Math.max(2, Math.floor(rh * 0.22));
    ctx.fillRect(
      x + ox + Math.floor((rw - dw) / 2),
      y + oy + rh - dh - 1,
      dw,
      dh,
    );
  }
}

function drawTopoCell(
  ctx: CanvasRenderingContext2D,
  cell: MapCell,
  cs: number,
): void {
  const { row, col, elevation, cellType, buildingSize } = cell;
  const x = col * cs;
  const y = row * cs;
  let rgb: [number, number, number];

  if (elevation < 0) {
    const d = Math.max(0, Math.min(1, -elevation * 1.5));
    rgb = [
      Math.round(20 + d * 10),
      Math.round(60 + d * 20),
      Math.round(140 + d * 40),
    ];
  } else {
    const t = Math.max(0, Math.min(1, elevation / 0.9));
    if (t < 0.15) rgb = [180, 210, 130];
    else if (t < 0.4) {
      const f = (t - 0.15) / 0.25;
      rgb = [
        Math.round(180 - f * 40),
        Math.round(210 - f * 50),
        Math.round(130 - f * 30),
      ];
    } else if (t < 0.7) {
      const f = (t - 0.4) / 0.3;
      rgb = [
        Math.round(140 - f * 20),
        Math.round(160 - f * 30),
        Math.round(100 + f * 30),
      ];
    } else {
      const f = Math.min(1, (t - 0.7) / 0.3);
      rgb = [
        Math.round(120 + f * 120),
        Math.round(130 + f * 110),
        Math.round(130 + f * 110),
      ];
    }
  }

  ctx.fillStyle = `rgb(${rgb})`;
  ctx.fillRect(x, y, cs, cs);

  // Contour lines
  // (nécessite les cellules voisines — à passer en paramètre dans l'implémentation finale)
  // Les lignes de contour sont dessinées lors du drawFrame complet (voir renderer.drawFrame)

  // Overlay constructions
  if (cellType === CellType.ROAD) {
    ctx.fillStyle = "rgba(200,120,60,0.7)";
    ctx.fillRect(x + 2, y + 2, cs - 4, cs - 4);
  } else if (
    (cellType === CellType.HOUSE ||
      cellType === CellType.SHOP ||
      cellType === CellType.SCHOOL) &&
    buildingSize > 0
  ) {
    ctx.fillStyle =
      cellType === CellType.HOUSE
        ? "rgba(230,180,80,0.85)"
        : cellType === CellType.SHOP
          ? "rgba(180,80,180,0.85)"
          : "rgba(80,120,200,0.85)";
    ctx.fillRect(x + 1, y + 1, cs - 2, cs - 2);
  } else if (cellType === CellType.FARM) {
    ctx.fillStyle = "rgba(180,200,60,0.5)";
    ctx.fillRect(x, y, cs, cs);
  } else if (cellType === CellType.QUARRY) {
    ctx.fillStyle = "rgba(80,80,80,0.6)";
    ctx.fillRect(x + 1, y + 1, cs - 2, cs - 2);
  }
}

/** Dessine la frame complète. À appeler dans requestAnimationFrame. */
export function drawFrame(
  ctx: CanvasRenderingContext2D,
  cells: MapCell[],
  cellSize: number,
  cols: number,
  rows: number,
  viewMode: ViewMode,
): void {
  ctx.clearRect(0, 0, cols * cellSize, rows * cellSize);

  // Build grid for topo contour lines
  const grid: (MapCell | undefined)[][] = Array.from({ length: rows }, () =>
    new Array(cols).fill(undefined),
  );
  for (const cell of cells) grid[cell.row][cell.col] = cell;

  for (const cell of cells) {
    drawCell(ctx, cell, cellSize, viewMode);
  }

  // Contour lines pass (topo only)
  if (viewMode === "topo") {
    const levels = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8];
    for (const cell of cells) {
      const { row, col, elevation } = cell;
      const x = col * cellSize;
      const y = row * cellSize;
      for (const lv of levels) {
        const nbs = [
          grid[row - 1]?.[col],
          grid[row + 1]?.[col],
          grid[row]?.[col - 1],
          grid[row]?.[col + 1],
        ].filter(Boolean) as MapCell[];
        const crosses = nbs.some(
          (nb) => (elevation - lv) * (nb.elevation - lv) < 0,
        );
        if (crosses) {
          const isMajor = Math.abs(lv % 0.2) < 0.01;
          ctx.fillStyle = isMajor ? "rgba(0,0,0,0.35)" : "rgba(0,0,0,0.18)";
          ctx.fillRect(x, y, cellSize, cellSize);
        }
      }
    }
  }
}
```

---

## 8. Query Keys Factory

### `src/queries/keys.ts`

```typescript
export const gameKeys = {
  all: ["games"] as const,
  lists: () => [...gameKeys.all, "list"] as const,
  detail: (gameId: string) => [...gameKeys.all, "detail", gameId] as const,
};

export const resourceKeys = {
  all: ["resources"] as const,
  byGame: (gameId: string) => [...resourceKeys.all, gameId] as const,
};

export const mapKeys = {
  all: ["mapCells"] as const,
  byGame: (gameId: string) => [...mapKeys.all, gameId] as const,
  cell: (gameId: string, row: number, col: number) =>
    [...mapKeys.byGame(gameId), row, col] as const,
};
```

---

## 9. React Query hooks

### `src/queries/game.queries.ts`

```typescript
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { gameKeys, mapKeys, resourceKeys } from "./keys";
import { gameService } from "../services/game.service";
import { terrainService } from "../services/terrain.service";
import { mapService } from "../services/map.service";
import type { GameConfig } from "../types";

export function useGame(gameId: string | null) {
  return useQuery({
    queryKey: gameId ? gameKeys.detail(gameId) : ["games", "none"],
    queryFn: () => gameService.get(gameId!),
    enabled: !!gameId,
  });
}

export function useCreateGame() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (config: GameConfig) => {
      const game = await gameService.create(config);
      const cells = terrainService.generateIsland(config);
      await mapService.putCells(game.id, cells);
      return game;
    },
    onSuccess: (game) => {
      queryClient.invalidateQueries({ queryKey: gameKeys.lists() });
      queryClient.setQueryData(gameKeys.detail(game.id), game);
    },
  });
}

export function useDeleteGame() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (gameId: string) => gameService.delete(gameId),
    onSuccess: (_data, gameId) => {
      queryClient.invalidateQueries({ queryKey: gameKeys.lists() });
      queryClient.removeQueries({ queryKey: gameKeys.detail(gameId) });
      queryClient.removeQueries({ queryKey: resourceKeys.byGame(gameId) });
      queryClient.removeQueries({ queryKey: mapKeys.byGame(gameId) });
    },
  });
}
```

### `src/queries/resources.queries.ts`

```typescript
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { resourceKeys } from "./keys";
import { resourcesService } from "../services/resources.service";
import type { ResourceDelta } from "../types";

export function useResources(gameId: string | null) {
  return useQuery({
    queryKey: gameId ? resourceKeys.byGame(gameId) : ["resources", "none"],
    queryFn: () => resourcesService.get(gameId!),
    enabled: !!gameId,
  });
}

export function useUpdateResources(gameId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (delta: ResourceDelta) =>
      resourcesService.update(gameId, delta),
    onSuccess: (updated) => {
      queryClient.setQueryData(resourceKeys.byGame(gameId), updated);
    },
  });
}
```

### `src/queries/map.queries.ts`

```typescript
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { mapKeys } from "./keys";
import { mapService } from "../services/map.service";
import type { MapCell } from "../types";

export function useMapCells(gameId: string | null) {
  return useQuery({
    queryKey: gameId ? mapKeys.byGame(gameId) : ["mapCells", "none"],
    queryFn: () => mapService.getAllCells(gameId!),
    enabled: !!gameId,
    staleTime: Infinity, // la carte ne devient pas stale automatiquement
  });
}

export function useUpdateCell(gameId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (cell: MapCell) => mapService.putCell(gameId, cell),
    onSuccess: (_data, cell) => {
      // Mise à jour optimiste du cache local
      queryClient.setQueryData<MapCell[]>(mapKeys.byGame(gameId), (old) => {
        if (!old) return old;
        return old.map((c) =>
          c.row === cell.row && c.col === cell.col ? cell : c,
        );
      });
    },
  });
}

export function useUpdateCells(gameId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (cells: MapCell[]) => mapService.putCells(gameId, cells),
    onSuccess: (_data, cells) => {
      queryClient.setQueryData<MapCell[]>(mapKeys.byGame(gameId), (old) => {
        if (!old) return old;
        const map = new Map(cells.map((c) => [`${c.row}-${c.col}`, c]));
        return old.map((c) => map.get(`${c.row}-${c.col}`) ?? c);
      });
    },
  });
}
```

---

## 10. Zustand Session Store

### `src/store/session.store.ts`

```typescript
import { create } from "zustand";
import type { ToolType, ViewMode } from "../types/game";

interface SessionState {
  currentGameId: string | null;
  tool: ToolType;
  viewMode: ViewMode;
  isPlaying: boolean;
  panX: number;
  panY: number;
  infoMessage: string;

  setGameId: (id: string | null) => void;
  setTool: (tool: ToolType) => void;
  setViewMode: (mode: ViewMode) => void;
  setPlaying: (playing: boolean) => void;
  setPan: (x: number, y: number) => void;
  setInfo: (msg: string) => void;
}

export const useSessionStore = create<SessionState>((set) => ({
  currentGameId: null,
  tool: "road",
  viewMode: "color",
  isPlaying: false,
  panX: 0,
  panY: 0,
  infoMessage: "",

  setGameId: (id) => set({ currentGameId: id }),
  setTool: (tool) => set({ tool }),
  setViewMode: (viewMode) => set({ viewMode }),
  setPlaying: (isPlaying) => set({ isPlaying }),
  setPan: (panX, panY) => set({ panX, panY }),
  setInfo: (infoMessage) => set({ infoMessage }),
}));
```

---

## 11. Hooks

### `src/hooks/usePan.ts`

```typescript
import { useRef, useCallback, useEffect } from "react";
import { useSessionStore } from "../store/session.store";

interface PanOptions {
  canvasWidth: number;
  canvasHeight: number;
  viewportRef: React.RefObject<HTMLDivElement>;
  onTap: (viewX: number, viewY: number) => void;
}

export function usePan({
  canvasWidth,
  canvasHeight,
  viewportRef,
  onTap,
}: PanOptions) {
  const { panX, panY, setPan } = useSessionStore();
  const panRef = useRef({ x: panX, y: panY });
  const dragRef = useRef<{
    startX: number;
    startY: number;
    panStartX: number;
    panStartY: number;
    moved: boolean;
    isMulti: boolean;
  } | null>(null);

  const clamp = useCallback(
    (x: number, y: number): [number, number] => {
      const vp = viewportRef.current;
      if (!vp) return [x, y];
      const maxX = Math.max(0, canvasWidth - vp.clientWidth);
      const maxY = Math.max(0, canvasHeight - vp.clientHeight);
      return [Math.max(0, Math.min(maxX, x)), Math.max(0, Math.min(maxY, y))];
    },
    [canvasWidth, canvasHeight, viewportRef],
  );

  const applyPan = useCallback(
    (x: number, y: number) => {
      const [cx, cy] = clamp(x, y);
      panRef.current = { x: cx, y: cy };
      setPan(cx, cy);
    },
    [clamp, setPan],
  );

  // Desktop
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;

    const onMouseDown = (e: MouseEvent) => {
      dragRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        panStartX: panRef.current.x,
        panStartY: panRef.current.y,
        moved: false,
        isMulti: false,
      };
    };
    const onMouseMove = (e: MouseEvent) => {
      if (!dragRef.current) return;
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (Math.abs(dx) + Math.abs(dy) > 5) dragRef.current.moved = true;
      applyPan(dragRef.current.panStartX - dx, dragRef.current.panStartY - dy);
    };
    const onMouseUp = (e: MouseEvent) => {
      if (dragRef.current && !dragRef.current.moved) {
        onTap(e.clientX, e.clientY);
      }
      dragRef.current = null;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      applyPan(panRef.current.x + e.deltaX, panRef.current.y + e.deltaY);
    };

    vp.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    vp.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      vp.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      vp.removeEventListener("wheel", onWheel);
    };
  }, [applyPan, onTap, viewportRef]);

  // Touch : 1 doigt = tap/outil, 2 doigts = pan
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;

    let touch1Start: { x: number; y: number; px: number; py: number } | null =
      null;
    let isMulti = false;
    let moved = false;

    const onTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      if (e.touches.length === 1) {
        touch1Start = {
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
          px: panRef.current.x,
          py: panRef.current.y,
        };
        isMulti = false;
        moved = false;
      } else if (e.touches.length >= 2) {
        isMulti = true;
        const mx = (e.touches[0].clientX + e.touches[1].clientX) / 2;
        const my = (e.touches[0].clientY + e.touches[1].clientY) / 2;
        touch1Start = {
          x: mx,
          y: my,
          px: panRef.current.x,
          py: panRef.current.y,
        };
      }
    };
    const onTouchMove = (e: TouchEvent) => {
      e.preventDefault();
      if (!touch1Start) return;
      if (e.touches.length >= 2 || isMulti) {
        isMulti = true;
        const mx = (e.touches[0].clientX + e.touches[1].clientX) / 2;
        const my = (e.touches[0].clientY + e.touches[1].clientY) / 2;
        applyPan(
          touch1Start.px - (mx - touch1Start.x),
          touch1Start.py - (my - touch1Start.y),
        );
      } else {
        const dx = e.touches[0].clientX - touch1Start.x;
        const dy = e.touches[0].clientY - touch1Start.y;
        if (Math.abs(dx) + Math.abs(dy) > 6) moved = true;
      }
    };
    const onTouchEnd = (e: TouchEvent) => {
      e.preventDefault();
      if (!isMulti && !moved && touch1Start) {
        onTap(touch1Start.x, touch1Start.y);
      }
      if (e.touches.length === 0) {
        touch1Start = null;
        isMulti = false;
        moved = false;
      }
    };

    vp.addEventListener("touchstart", onTouchStart, { passive: false });
    vp.addEventListener("touchmove", onTouchMove, { passive: false });
    vp.addEventListener("touchend", onTouchEnd, { passive: false });
    return () => {
      vp.removeEventListener("touchstart", onTouchStart);
      vp.removeEventListener("touchmove", onTouchMove);
      vp.removeEventListener("touchend", onTouchEnd);
    };
  }, [applyPan, onTap, viewportRef]);

  return { panX, panY };
}
```

### `src/hooks/useCanvas.ts`

```typescript
import { useRef, useCallback } from "react";
import type { MapCell } from "../types";
import type { ViewMode } from "../types/game";
import { drawFrame } from "../engine/renderer";

export function useCanvas(cols: number, rows: number, cellSize: number) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const render = useCallback(
    (cells: MapCell[], viewMode: ViewMode) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      drawFrame(ctx, cells, cellSize, cols, rows, viewMode);
    },
    [cols, rows, cellSize],
  );

  return { canvasRef, render };
}
```

### `src/hooks/useSimulation.ts`

```typescript
import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSessionStore } from "../store/session.store";
import { simulationService } from "../services/simulation.service";
import { mapService } from "../services/map.service";
import { resourcesService } from "../services/resources.service";
import { gameService } from "../services/game.service";
import { mapKeys, resourceKeys, gameKeys } from "../queries/keys";
import type { MapCell, Resources } from "../types";
import type { GameConfig } from "../types/game";

interface SimulationOptions {
  gameId: string;
  config: GameConfig;
  tickIntervalMs?: number;
}

export function useSimulation({
  gameId,
  config,
  tickIntervalMs = 750,
}: SimulationOptions) {
  const { isPlaying } = useSessionStore();
  const queryClient = useQueryClient();
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!isPlaying) {
      if (intervalRef.current) clearInterval(intervalRef.current);
      return;
    }

    intervalRef.current = setInterval(async () => {
      const cells = queryClient.getQueryData<MapCell[]>(mapKeys.byGame(gameId));
      const resources = queryClient.getQueryData<Resources>(
        resourceKeys.byGame(gameId),
      );
      if (!cells || !resources) return;

      const { updatedCells, resourceDelta } = simulationService.tick(
        cells,
        config,
      );

      // Update cache optimistically
      if (updatedCells.length > 0) {
        queryClient.setQueryData<MapCell[]>(mapKeys.byGame(gameId), (old) => {
          if (!old) return old;
          const map = new Map(
            updatedCells.map((c) => [`${c.row}-${c.col}`, c]),
          );
          return old.map((c) => map.get(`${c.row}-${c.col}`) ?? c);
        });
      }

      const newResources: Resources = {
        gold: Math.min(
          99999,
          Math.max(0, resources.gold + (resourceDelta.gold ?? 0)),
        ),
        food: Math.min(
          9999,
          Math.max(0, resources.food + (resourceDelta.food ?? 0)),
        ),
        wood: resources.wood,
        stone: Math.min(
          9999,
          Math.max(0, resources.stone + (resourceDelta.stone ?? 0)),
        ),
        population: resourceDelta.population ?? resources.population,
      };
      queryClient.setQueryData(resourceKeys.byGame(gameId), newResources);

      // Persist to IndexedDB (non-bloquant)
      void (async () => {
        if (updatedCells.length > 0)
          await mapService.putCells(gameId, updatedCells);
        await resourcesService.set(gameId, newResources);
        const game = queryClient.getQueryData<{ turn: number }>(
          gameKeys.detail(gameId),
        );
        if (game) await gameService.updateTurn(gameId, (game.turn ?? 0) + 1);
      })();
    }, tickIntervalMs);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [isPlaying, gameId, config, tickIntervalMs, queryClient]);
}
```

### `src/hooks/useTool.ts`

```typescript
import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSessionStore } from "../store/session.store";
import { mapKeys, resourceKeys } from "../queries/keys";
import { mapService } from "../services/map.service";
import { resourcesService } from "../services/resources.service";
import { CellType, TerrainType } from "../types/terrain";
import {
  getRoadCost,
  canPlaceRoad,
  canPlaceFarm,
  canPlaceQuarry,
  canDeforest,
  TOOL_COSTS,
  DEFOREST_YIELD,
} from "../engine/rules";
import { hasRoadNearby } from "../engine/pathfinding";
import type { MapCell, Resources } from "../types";
import type { GameConfig } from "../types/game";

export function useTool(gameId: string, config: GameConfig) {
  const { tool, setInfo } = useSessionStore();
  const queryClient = useQueryClient();

  const applyTool = useCallback(
    async (row: number, col: number) => {
      const cells = queryClient.getQueryData<MapCell[]>(mapKeys.byGame(gameId));
      const resources = queryClient.getQueryData<Resources>(
        resourceKeys.byGame(gameId),
      );
      if (!cells || !resources) return;

      const cell = cells.find((c) => c.row === row && c.col === col);
      if (!cell) return;

      const grid: (MapCell | undefined)[][] = Array.from(
        { length: config.rows },
        () => new Array(config.cols).fill(undefined),
      );
      for (const c of cells) grid[c.row][c.col] = c;

      let updatedCells: MapCell[] = [];
      let resourceDelta: Partial<Resources> = {};

      if (tool === "road") {
        const { ok, reason } = canPlaceRoad(cell);
        if (!ok) {
          setInfo(reason ?? "");
          return;
        }
        const cost = getRoadCost(cell);
        if (resources.gold < cost) {
          setInfo(`Pas assez d'or (${cost}💰 requis)`);
          return;
        }
        updatedCells = [{ ...cell, cellType: CellType.ROAD, buildingSize: 1 }];
        resourceDelta = { gold: -cost };
        setInfo(`Route posée (${cost}💰)`);
      } else if (tool === "clear") {
        const { ok, reason } = canDeforest(cell);
        if (!ok) {
          setInfo(reason ?? "");
          return;
        }
        updatedCells = [{ ...cell, cellType: CellType.CLEAR }];
        resourceDelta = { wood: DEFOREST_YIELD.wood };
        setInfo(`+${DEFOREST_YIELD.wood}🪵`);
      } else if (tool === "farm") {
        const { ok, reason } = canPlaceFarm(cell);
        if (!ok) {
          setInfo(reason ?? "");
          return;
        }
        if (resources.wood < TOOL_COSTS.farm.wood) {
          setInfo(`${TOOL_COSTS.farm.wood}🪵 requis`);
          return;
        }
        updatedCells = [{ ...cell, cellType: CellType.FARM }];
        resourceDelta = { wood: -TOOL_COSTS.farm.wood };
        setInfo("Champ créé");
      } else if (tool === "quarry") {
        const nearRoad = hasRoadNearby(grid, row, col, 4, config);
        const { ok, reason } = canPlaceQuarry(cell, nearRoad);
        if (!ok) {
          setInfo(reason ?? "");
          return;
        }
        if (resources.wood < TOOL_COSTS.quarry.wood) {
          setInfo(`${TOOL_COSTS.quarry.wood}🪵 requis`);
          return;
        }
        updatedCells = [{ ...cell, cellType: CellType.QUARRY }];
        resourceDelta = { wood: -TOOL_COSTS.quarry.wood };
        setInfo("Carrière ouverte");
      } else if (tool === "demolish") {
        // Trouver l'ancre si sous-cellule
        let anchor = cell;
        if (
          (cell.cellType === CellType.HOUSE ||
            cell.cellType === CellType.SHOP ||
            cell.cellType === CellType.SCHOOL) &&
          cell.buildingSize === 0
        ) {
          for (let dr = -3; dr <= 0; dr++) {
            for (let dc = -3; dc <= 0; dc++) {
              const candidate = grid[row + dr]?.[col + dc];
              if (
                candidate &&
                candidate.buildingSize > 0 &&
                candidate.cellType === cell.cellType
              ) {
                anchor = candidate;
                break;
              }
            }
          }
        }

        if (
          anchor.cellType === CellType.HOUSE ||
          anchor.cellType === CellType.SHOP ||
          anchor.cellType === CellType.SCHOOL
        ) {
          const sz = anchor.buildingSize || 1;
          for (let dr = 0; dr < sz; dr++) {
            for (let dc = 0; dc < sz; dc++) {
              const tc = grid[anchor.row + dr]?.[anchor.col + dc];
              if (tc) {
                updatedCells.push({
                  ...tc,
                  cellType:
                    tc.terrainType === TerrainType.FOREST
                      ? CellType.CLEAR
                      : (tc.terrainType as unknown as (typeof CellType)[keyof typeof CellType]),
                  buildingSize: 1,
                  growProgress: 0,
                  cellAge: 0,
                });
              }
            }
          }
          setInfo("Bâtiment démoli");
        } else if (cell.cellType === CellType.ROAD) {
          updatedCells = [
            {
              ...cell,
              cellType:
                cell.terrainType === TerrainType.WATER
                  ? CellType.WATER
                  : cell.terrainType === TerrainType.CLIFF
                    ? CellType.CLIFF
                    : CellType.CLEAR,
              buildingSize: 1,
            },
          ];
          setInfo("Route supprimée");
        } else if (cell.cellType === CellType.FARM) {
          updatedCells = [{ ...cell, cellType: CellType.CLEAR }];
          setInfo("Champ retiré");
        } else if (cell.cellType === CellType.QUARRY) {
          updatedCells = [{ ...cell, cellType: CellType.CLIFF }];
          setInfo("Carrière fermée");
        } else {
          setInfo("Rien à démolir ici");
          return;
        }
      }

      if (updatedCells.length === 0) return;

      // Mise à jour optimiste du cache
      const newResources: Resources = {
        ...resources,
        gold: Math.max(0, resources.gold + (resourceDelta.gold ?? 0)),
        food: Math.max(0, resources.food + (resourceDelta.food ?? 0)),
        wood: Math.max(0, resources.wood + (resourceDelta.wood ?? 0)),
        stone: Math.max(0, resources.stone + (resourceDelta.stone ?? 0)),
      };

      queryClient.setQueryData<MapCell[]>(mapKeys.byGame(gameId), (old) => {
        if (!old) return old;
        const map = new Map(updatedCells.map((c) => [`${c.row}-${c.col}`, c]));
        return old.map((c) => map.get(`${c.row}-${c.col}`) ?? c);
      });
      queryClient.setQueryData(resourceKeys.byGame(gameId), newResources);

      // Persist
      await mapService.putCells(gameId, updatedCells);
      await resourcesService.set(gameId, newResources);
    },
    [tool, gameId, config, queryClient, setInfo],
  );

  return { applyTool };
}
```

---

## 12. Composants React (Mantine)

### `src/components/HUD.tsx`

```tsx
import { Group, Text, Badge } from "@mantine/core";
import { useResources } from "../queries/resources.queries";
import { useGame } from "../queries/game.queries";
import { useSessionStore } from "../store/session.store";

export function HUD() {
  const gameId = useSessionStore((s) => s.currentGameId);
  const { data: resources } = useResources(gameId);
  const { data: game } = useGame(gameId);

  if (!resources) return null;

  const items = [
    { icon: "💰", label: "Or", value: Math.floor(resources.gold) },
    { icon: "🌾", label: "Nourr.", value: resources.food.toFixed(1) },
    { icon: "🪵", label: "Bois", value: resources.wood.toFixed(1) },
    { icon: "🪨", label: "Pierre", value: resources.stone.toFixed(1) },
    { icon: "👥", label: "Pop.", value: resources.population },
    { icon: "⏱", label: "Tour", value: game?.turn ?? 0 },
  ];

  return (
    <Group gap="xs" wrap="wrap" py={4}>
      {items.map((item) => (
        <Badge
          key={item.label}
          variant="light"
          leftSection={item.icon}
          size="sm"
        >
          {item.value}
        </Badge>
      ))}
    </Group>
  );
}
```

### `src/components/Toolbar.tsx`

```tsx
import { SegmentedControl, Stack, Text } from "@mantine/core";
import { useSessionStore } from "../store/session.store";
import type { ToolType } from "../types/game";

const TOOLS: Array<{ value: ToolType; label: string; hint: string }> = [
  { value: "road", label: "🛤 Route", hint: "Coût variable selon le terrain" },
  { value: "clear", label: "🪓 Défricher", hint: "+2🪵 par cellule" },
  { value: "farm", label: "🌾 Champ", hint: "5🪵 · sol libre requis" },
  { value: "quarry", label: "⛏ Carrière", hint: "8🪵 · falaise + route" },
  {
    value: "demolish",
    label: "🔨 Démolir",
    hint: "Supprime routes et bâtiments",
  },
];

export function Toolbar() {
  const { tool, setTool } = useSessionStore();

  const current = TOOLS.find((t) => t.value === tool);

  return (
    <Stack gap={4}>
      <SegmentedControl
        value={tool}
        onChange={(v) => setTool(v as ToolType)}
        data={TOOLS.map((t) => ({ value: t.value, label: t.label }))}
        size="xs"
        fullWidth
      />
      {current && (
        <Text size="xs" c="dimmed" ta="center">
          {current.hint}
        </Text>
      )}
    </Stack>
  );
}
```

### `src/components/Controls.tsx`

```tsx
import { Group, Button, ActionIcon, Tooltip } from "@mantine/core";
import {
  IconPlayerPlay,
  IconPlayerPause,
  IconPlayerSkipForward,
  IconRefresh,
  IconMap,
  IconPalette,
} from "@tabler/icons-react";
import { useSessionStore } from "../store/session.store";

interface ControlsProps {
  onStep: () => void;
  onReset: () => void;
}

export function Controls({ onStep, onReset }: ControlsProps) {
  const { isPlaying, setPlaying, viewMode, setViewMode } = useSessionStore();

  return (
    <Group gap="xs">
      <Button
        size="xs"
        variant={isPlaying ? "filled" : "light"}
        leftSection={
          isPlaying ? (
            <IconPlayerPause size={14} />
          ) : (
            <IconPlayerPlay size={14} />
          )
        }
        onClick={() => setPlaying(!isPlaying)}
      >
        {isPlaying ? "Pause" : "Play"}
      </Button>
      <Tooltip label="Avancer d'un tour">
        <ActionIcon
          variant="light"
          size="sm"
          onClick={onStep}
          disabled={isPlaying}
        >
          <IconPlayerSkipForward size={14} />
        </ActionIcon>
      </Tooltip>
      <Tooltip label="Nouvelle île">
        <ActionIcon variant="light" size="sm" color="red" onClick={onReset}>
          <IconRefresh size={14} />
        </ActionIcon>
      </Tooltip>
      <Tooltip label={viewMode === "color" ? "Vue relief" : "Vue couleur"}>
        <ActionIcon
          variant={viewMode === "topo" ? "filled" : "light"}
          size="sm"
          onClick={() => setViewMode(viewMode === "color" ? "topo" : "color")}
        >
          {viewMode === "color" ? (
            <IconMap size={14} />
          ) : (
            <IconPalette size={14} />
          )}
        </ActionIcon>
      </Tooltip>
    </Group>
  );
}
```

### `src/components/GameCanvas.tsx`

```tsx
import { useRef, useEffect, useCallback } from "react";
import { Box, Text } from "@mantine/core";
import { useMapCells } from "../queries/map.queries";
import { useSessionStore } from "../store/session.store";
import { useCanvas } from "../hooks/useCanvas";
import { usePan } from "../hooks/usePan";
import { useTool } from "../hooks/useTool";
import type { GameConfig } from "../types/game";

interface GameCanvasProps {
  gameId: string;
  config: GameConfig;
}

const VIEWPORT_HEIGHT = 500;

export function GameCanvas({ gameId, config }: GameCanvasProps) {
  const { cols, rows, cellSize } = config;
  const viewportRef = useRef<HTMLDivElement>(null);
  const { data: cells, isLoading } = useMapCells(gameId);
  const { viewMode, panX, panY } = useSessionStore();
  const { canvasRef, render } = useCanvas(cols, rows, cellSize);
  const { applyTool } = useTool(gameId, config);

  // Render whenever cells or viewMode change
  useEffect(() => {
    if (cells) render(cells, viewMode);
  }, [cells, viewMode, render]);

  const onTap = useCallback(
    (viewX: number, viewY: number) => {
      const rect = viewportRef.current?.getBoundingClientRect();
      if (!rect) return;
      const col = Math.floor((viewX - rect.left + panX) / cellSize);
      const row = Math.floor((viewY - rect.top + panY) / cellSize);
      void applyTool(row, col);
    },
    [panX, panY, cellSize, applyTool],
  );

  usePan({
    canvasWidth: cols * cellSize,
    canvasHeight: rows * cellSize,
    viewportRef,
    onTap,
  });

  if (isLoading) {
    return (
      <Box
        h={VIEWPORT_HEIGHT}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text c="dimmed">Génération de l'île...</Text>
      </Box>
    );
  }

  return (
    <Box
      ref={viewportRef}
      h={VIEWPORT_HEIGHT}
      style={{
        overflow: "hidden",
        position: "relative",
        borderRadius: 8,
        background: "#1a5fa0",
        touchAction: "none",
        cursor: "grab",
      }}
    >
      <canvas
        ref={canvasRef}
        width={cols * cellSize}
        height={rows * cellSize}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          imageRendering: "pixelated",
          transform: `translate(${-panX}px, ${-panY}px)`,
        }}
      />
    </Box>
  );
}
```

### `src/components/GameLayout.tsx`

```tsx
import { Stack, Divider, Text } from "@mantine/core";
import { HUD } from "./HUD";
import { GameCanvas } from "./GameCanvas";
import { Toolbar } from "./Toolbar";
import { Controls } from "./Controls";
import { useSimulation } from "../hooks/useSimulation";
import { useSessionStore } from "../store/session.store";
import type { GameConfig } from "../types/game";

interface GameLayoutProps {
  gameId: string;
  config: GameConfig;
  onStep: () => void;
  onReset: () => void;
}

export function GameLayout({
  gameId,
  config,
  onStep,
  onReset,
}: GameLayoutProps) {
  const infoMessage = useSessionStore((s) => s.infoMessage);
  useSimulation({ gameId, config });

  return (
    <Stack gap="xs">
      <HUD />
      <Divider />
      <GameCanvas gameId={gameId} config={config} />
      <Toolbar />
      <Controls onStep={onStep} onReset={onReset} />
      {infoMessage && (
        <Text size="xs" c="dimmed" ta="center">
          {infoMessage}
        </Text>
      )}
    </Stack>
  );
}
```

---

## 13. Page principale

### `src/pages/GamePage.tsx`

```tsx
import { useEffect, useCallback } from "react";
import { Container, Title, Button, Center, Loader } from "@mantine/core";
import { useSessionStore } from "../store/session.store";
import { useCreateGame } from "../queries/game.queries";
import { useSimulation } from "../hooks/useSimulation";
import { mapService } from "../services/map.service";
import { resourcesService } from "../services/resources.service";
import { simulationService } from "../services/simulation.service";
import { mapKeys, resourceKeys } from "../queries/keys";
import { useQueryClient } from "@tanstack/react-query";
import { GameLayout } from "../components/GameLayout";
import type { GameConfig, MapCell, Resources } from "../types";

const DEFAULT_CONFIG: GameConfig = {
  cols: 200,
  rows: 150,
  cellSize: 12,
  seed: 0, // sera remplacé à la création
  tickIntervalMs: 750,
};

export function GamePage() {
  const { currentGameId, setGameId } = useSessionStore();
  const { mutateAsync: createGame, isPending } = useCreateGame();
  const queryClient = useQueryClient();

  const startNewGame = useCallback(async () => {
    const config: GameConfig = {
      ...DEFAULT_CONFIG,
      seed: Math.floor(Math.random() * 99999),
    };
    const game = await createGame(config);
    setGameId(game.id);
  }, [createGame, setGameId]);

  // Auto-start on first load
  useEffect(() => {
    if (!currentGameId) void startNewGame();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleStep = useCallback(async () => {
    if (!currentGameId) return;
    const cells = queryClient.getQueryData<MapCell[]>(
      mapKeys.byGame(currentGameId),
    );
    const resources = queryClient.getQueryData<Resources>(
      resourceKeys.byGame(currentGameId),
    );
    if (!cells || !resources) return;
    const config = DEFAULT_CONFIG;
    const { updatedCells, resourceDelta } = simulationService.tick(
      cells,
      config,
    );
    if (updatedCells.length > 0) {
      queryClient.setQueryData<MapCell[]>(
        mapKeys.byGame(currentGameId),
        (old) => {
          if (!old) return old;
          const map = new Map(
            updatedCells.map((c) => [`${c.row}-${c.col}`, c]),
          );
          return old.map((c) => map.get(`${c.row}-${c.col}`) ?? c);
        },
      );
      await mapService.putCells(currentGameId, updatedCells);
    }
    const newRes: Resources = {
      ...resources,
      gold: Math.max(0, resources.gold + (resourceDelta.gold ?? 0)),
      food: Math.max(0, resources.food + (resourceDelta.food ?? 0)),
      stone: Math.max(0, resources.stone + (resourceDelta.stone ?? 0)),
      population: resourceDelta.population ?? resources.population,
    };
    queryClient.setQueryData(resourceKeys.byGame(currentGameId), newRes);
    await resourcesService.set(currentGameId, newRes);
  }, [currentGameId, queryClient]);

  if (isPending || !currentGameId) {
    return (
      <Center h="100vh">
        <Loader />
      </Center>
    );
  }

  return (
    <Container size="lg" py="md">
      <Title order={4} mb="xs">
        🏝 Île Urbanisation
      </Title>
      <GameLayout
        gameId={currentGameId}
        config={DEFAULT_CONFIG}
        onStep={handleStep}
        onReset={startNewGame}
      />
    </Container>
  );
}
```

---

## 14. App.tsx et main.tsx

### `src/App.tsx`

```tsx
import { MantineProvider } from "@mantine/core";
import "@mantine/core/styles.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { GamePage } from "./pages/GamePage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <MantineProvider>
        <GamePage />
      </MantineProvider>
    </QueryClientProvider>
  );
}
```

### `src/main.tsx`

```tsx
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
```

---

## 15. package.json (dépendances)

```json
{
  "name": "ile-urbanisation",
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "@mantine/core": "^7.11.0",
    "@mantine/hooks": "^7.11.0",
    "@tabler/icons-react": "^3.0.0",
    "@tanstack/react-query": "^5.51.0",
    "idb": "^8.0.0",
    "react": "^18.3.0",
    "react-dom": "^18.3.0",
    "uuid": "^10.0.0",
    "zustand": "^4.5.0"
  },
  "devDependencies": {
    "@types/react": "^18.3.0",
    "@types/react-dom": "^18.3.0",
    "@types/uuid": "^10.0.0",
    "@vitejs/plugin-react": "^4.3.0",
    "typescript": "^5.5.0",
    "vite": "^5.3.0"
  }
}
```

---

## 16. tsconfig.json

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "lib": ["ES2020", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "noEmit": true,
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true
  },
  "include": ["src"]
}
```

---

## 17. Règles de jeu — Rappel complet

### Actions du joueur

| Action             | Condition                               | Coût                   |
| ------------------ | --------------------------------------- | ---------------------- |
| Poser une route    | Cellule non-bâtiment, élévation > -0.15 | 5–40💰 (selon terrain) |
| Défricher          | Cellule = FOREST                        | Gratuit → +2🪵         |
| Créer un champ     | Cellule = CLEAR ou BEACH                | 5🪵                    |
| Créer une carrière | Terrain = CLIFF + route à portée 4      | 8🪵                    |
| Démolir            | Route, bâtiment, champ ou carrière      | Gratuit                |

### Coût des routes selon terrain

| Terrain          | Coût |
| ---------------- | ---- |
| Eau              | 40💰 |
| Falaise          | 25💰 |
| Élévation > 0.5  | 14💰 |
| Élévation > 0.25 | 9💰  |
| Plat             | 5💰  |

### Production par tour

| Source                       | Production    |
| ---------------------------- | ------------- |
| Champ (sans forêt proche)    | 0.25 🌾/tour  |
| Champ (max forêt, range 6)   | 0.75 🌾/tour  |
| Carrière (avec route proche) | 0.40 🪨/tour  |
| Maison (taille s)            | 0.3×s 💰/tour |
| Commerce (taille s)          | 0.7×s 💰/tour |
| École (taille s)             | 0.2×s 💰/tour |

### Émergence des bâtiments

- Uniquement sur CLEAR ou BEACH **directement adjacent à une route**
- Probabilité : `max(0, (âge - 8) / 180) × 0.6` (montée très progressive)
- Type : HOUSE par défaut, SHOP si `shops < houses/4 && houses > 3`, SCHOOL si `schools < houses/6 && houses > 6`
- Taille : 1×1 (64%), 2×2 (28%), 3×3 (8%) — vérifie que le bloc est libre ET adjacent à une route
- Maximum 2 bâtiments spawned par tour
- Animation de croissance : `growProgress` de 0 à 1 sur plusieurs tours (vitesse aléatoire ~0.08–0.14/tour)

---

## 18. Consignes pour Claude Code

1. **Initialiser le projet** avec `npm create vite@latest ile-urbanisation -- --template react-ts`, puis installer les dépendances listées en section 15.

2. **Créer les fichiers dans l'ordre** : types → db → engine → services → queries → store → hooks → components → pages. Cet ordre évite les imports circulaires.

3. **IndexedDB est async partout** : ne jamais appeler les services hors d'une fonction async. Les hooks react-query gèrent l'async naturellement.

4. **Le canvas ne contient aucun state React** : il lit les données depuis le cache react-query (via `queryClient.getQueryData`) et re-rend via `useEffect`. Ne pas stocker les cellules dans un `useState` local.

5. **Les mises à jour optimistes** sont appliquées d'abord au cache react-query (`queryClient.setQueryData`), puis persistées en IndexedDB de façon non-bloquante (`void asyncFn()`). Cela garantit que le canvas se met à jour immédiatement.

6. **Le rendu canvas** doit utiliser `image-rendering: pixelated` et `transform: translate(...)` pour le pan (pas `scrollLeft`/`scrollTop`).

7. **Mobile first** : 1 doigt = outil, 2 doigts = pan. Ne pas utiliser `touch-action: pan-y` ou `pan-x` sur le viewport — utiliser `touch-action: none` et gérer manuellement.

8. **Performance** : la carte 200×150 = 30 000 cellules. Le tick de simulation doit éviter de créer des tableaux intermédiaires inutiles. L'écriture en IndexedDB se fait en batch (`putCells` avec transaction unique).

9. **Pas de `any`** dans TypeScript. Utiliser `as unknown as TargetType` pour les casts nécessaires (notamment entre `TerrainType` et `CellType` qui partagent des valeurs).

10. **Zustand pour l'état de session uniquement** (outil, vue, pan, message info). Tout ce qui doit survivre à un refresh va dans IndexedDB.
