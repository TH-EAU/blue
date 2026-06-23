import type { MapCell } from "../types";
import { CellType } from "../types/terrain";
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

  if (cellType === CellType.FOREST) {
    ctx.fillStyle = "rgba(0,50,0,0.2)";
    ctx.beginPath();
    ctx.arc(x + cs / 2, y + cs / 2, cs * 0.38, 0, Math.PI * 2);
    ctx.fill();
  }
  if (cellType === CellType.ROAD) {
    // Bandes latérales sombres (trottoir)
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.fillRect(x, y, cs, 2);
    ctx.fillRect(x, y + cs - 2, cs, 2);
    ctx.fillRect(x, y, 2, cs);
    ctx.fillRect(x + cs - 2, y, 2, cs);
    // Ligne centrale pointillée
    ctx.fillStyle = "rgba(255,255,220,0.45)";
    const dashLen = Math.max(2, Math.floor(cs * 0.25));
    const gap = Math.max(2, Math.floor(cs * 0.2));
    for (let d = gap; d < cs - gap; d += dashLen + gap) {
      ctx.fillRect(x + cs / 2 - 1, y + d, 2, dashLen);
      ctx.fillRect(x + d, y + cs / 2 - 1, dashLen, 2);
    }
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

export function drawFrame(
  ctx: CanvasRenderingContext2D,
  cells: MapCell[],
  cellSize: number,
  cols: number,
  rows: number,
  viewMode: ViewMode,
): void {
  ctx.clearRect(0, 0, cols * cellSize, rows * cellSize);

  const grid: (MapCell | undefined)[][] = Array.from({ length: rows }, () =>
    new Array(cols).fill(undefined),
  );
  for (const cell of cells) grid[cell.row][cell.col] = cell;

  for (const cell of cells) {
    drawCell(ctx, cell, cellSize, viewMode);
  }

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
