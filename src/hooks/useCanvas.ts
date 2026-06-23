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
