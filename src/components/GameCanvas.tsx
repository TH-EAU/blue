import { useRef, useEffect, useCallback, useState } from "react";
import { Box, Text } from "@mantine/core";
import { useMapCells } from "../queries/map.queries";
import { useSessionStore } from "../store/session.store";
import { useCanvas } from "../hooks/useCanvas";
import { usePan } from "../hooks/usePan";
import { useTool } from "../hooks/useTool";
import { CellType } from "../types/terrain";
import type { MapCell, GameConfig } from "../types";

interface GameCanvasProps {
  gameId: string;
  config: GameConfig;
}

const VIEWPORT_HEIGHT = 500;

const BUILDING_LABELS: Partial<Record<number, { icon: string; name: string }>> =
  {
    [CellType.HOUSE]: { icon: "🏠", name: "Maison" },
    [CellType.SHOP]: { icon: "🏪", name: "Commerce" },
    [CellType.SCHOOL]: { icon: "🏫", name: "École" },
  };

interface HoverInfo {
  cell: MapCell;
  x: number;
  y: number;
}

export function GameCanvas({ gameId, config }: GameCanvasProps) {
  const { cols, rows, cellSize } = config;
  const viewportRef = useRef<HTMLDivElement>(null);
  const { data: cells, isLoading } = useMapCells(gameId);
  const { viewMode, panX, panY, tool, zoom, setZoom } = useSessionStore();
  const effectiveCellSize = cellSize * zoom;
  const { canvasRef, render } = useCanvas(cols, rows, effectiveCellSize);
  const { applyTool } = useTool(gameId, config);
  const [hoverInfo, setHoverInfo] = useState<HoverInfo | null>(null);

  useEffect(() => {
    if (cells) render(cells, viewMode);
  }, [cells, viewMode, render]);

  // Hover tracking for building popover
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;

    const onMouseMove = (e: MouseEvent) => {
      if (tool !== "pan" || !cells) {
        setHoverInfo(null);
        return;
      }
      const rect = vp.getBoundingClientRect();
      const col = Math.floor((e.clientX - rect.left + panX) / effectiveCellSize);
      const row = Math.floor((e.clientY - rect.top + panY) / effectiveCellSize);
      const cell = cells.find((c) => c.row === row && c.col === col) ?? null;
      if (
        cell &&
        (cell.cellType === CellType.HOUSE ||
          cell.cellType === CellType.SHOP ||
          cell.cellType === CellType.SCHOOL)
      ) {
        setHoverInfo({ cell, x: e.clientX - rect.left, y: e.clientY - rect.top });
      } else {
        setHoverInfo(null);
      }
    };
    const onMouseLeave = () => setHoverInfo(null);

    vp.addEventListener("mousemove", onMouseMove);
    vp.addEventListener("mouseleave", onMouseLeave);
    return () => {
      vp.removeEventListener("mousemove", onMouseMove);
      vp.removeEventListener("mouseleave", onMouseLeave);
    };
  }, [tool, cells, panX, panY, effectiveCellSize]);

  // Clear hover when tool changes away from pan
  useEffect(() => {
    if (tool !== "pan") setHoverInfo(null);
  }, [tool]);

  const onTap = useCallback(
    (viewX: number, viewY: number) => {
      const rect = viewportRef.current?.getBoundingClientRect();
      if (!rect) return;
      const col = Math.floor((viewX - rect.left + panX) / effectiveCellSize);
      const row = Math.floor((viewY - rect.top + panY) / effectiveCellSize);
      void applyTool(row, col);
    },
    [panX, panY, effectiveCellSize, applyTool],
  );

  usePan({
    canvasWidth: cols * effectiveCellSize,
    canvasHeight: rows * effectiveCellSize,
    viewportRef,
    onTap,
    tool,
    zoom,
    setZoom,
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
        cursor: tool === "pan" ? "grab" : "crosshair",
      }}
    >
      <canvas
        ref={canvasRef}
        width={cols * effectiveCellSize}
        height={rows * effectiveCellSize}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          imageRendering: "pixelated",
          transform: `translate(${-panX}px, ${-panY}px)`,
        }}
      />
      {hoverInfo && <BuildingPopover info={hoverInfo} />}
    </Box>
  );
}

function BuildingPopover({ info }: { info: HoverInfo }) {
  const { cell, x, y } = info;
  const label = BUILDING_LABELS[cell.cellType];
  if (!label) return null;

  const size = cell.buildingSize > 0 ? cell.buildingSize : 1;
  const sizeLabel = `${size}×${size}`;
  const inhabitants = cell.cellType === CellType.HOUSE ? size * 2 : null;

  return (
    <Box
      style={{
        position: "absolute",
        left: x + 14,
        top: y - 8,
        background: "rgba(255,255,255,0.95)",
        border: "1px solid rgba(0,0,0,0.15)",
        borderRadius: 6,
        padding: "6px 10px",
        pointerEvents: "none",
        fontSize: 12,
        lineHeight: 1.6,
        boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
        whiteSpace: "nowrap",
        zIndex: 10,
      }}
    >
      <div style={{ fontWeight: 600 }}>
        {label.icon} {label.name}
      </div>
      <div style={{ color: "#666" }}>Taille : {sizeLabel}</div>
      {inhabitants !== null && (
        <div style={{ color: "#666" }}>👥 {inhabitants} habitants</div>
      )}
    </Box>
  );
}
