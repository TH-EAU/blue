import { useRef, useCallback, useEffect } from "react";
import { useSessionStore } from "../store/session.store";
import type { ToolType } from "../types/game";

interface PanOptions {
  canvasWidth: number;
  canvasHeight: number;
  viewportRef: React.RefObject<HTMLDivElement | null>;
  onTap: (viewX: number, viewY: number) => void;
  tool: ToolType;
  zoom: number;
  setZoom: (z: number) => void;
}

export function usePan({
  canvasWidth,
  canvasHeight,
  viewportRef,
  onTap,
  tool,
  zoom,
  setZoom,
}: PanOptions) {
  const { panX, panY, setPan } = useSessionStore();
  const panRef = useRef({ x: panX, y: panY });
  const zoomRef = useRef(zoom);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    panStartX: number;
    panStartY: number;
    moved: boolean;
  } | null>(null);

  // Keep zoomRef in sync
  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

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

  // Desktop mouse
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;

    const onMouseDown = (e: MouseEvent) => {
      if (tool !== "pan") return;
      dragRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        panStartX: panRef.current.x,
        panStartY: panRef.current.y,
        moved: false,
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
      if (dragRef.current) {
        // Pan tool: tap does nothing
        dragRef.current = null;
      } else if (tool !== "pan") {
        // Other tools: every click is a tap
        onTap(e.clientX, e.clientY);
      }
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (tool !== "pan") return;
      const factor = e.deltaY > 0 ? 0.9 : 1.1;
      const newZoom = Math.min(3, Math.max(0.5, zoomRef.current * factor));
      setZoom(newZoom);
      applyPan(panRef.current.x, panRef.current.y);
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
  }, [applyPan, onTap, viewportRef, tool, setZoom]);

  // Touch: 1 finger = tap/tool, 2 fingers = always pan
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
      } else if (tool === "pan") {
        // Single-finger pan only in pan tool
        const dx = e.touches[0].clientX - touch1Start.x;
        const dy = e.touches[0].clientY - touch1Start.y;
        if (Math.abs(dx) + Math.abs(dy) > 6) moved = true;
        if (moved) {
          applyPan(touch1Start.px - dx, touch1Start.py - dy);
        }
      } else {
        const dx = e.touches[0].clientX - touch1Start.x;
        const dy = e.touches[0].clientY - touch1Start.y;
        if (Math.abs(dx) + Math.abs(dy) > 6) moved = true;
      }
    };
    const onTouchEnd = (e: TouchEvent) => {
      e.preventDefault();
      if (!isMulti && !moved && touch1Start && tool !== "pan") {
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
  }, [applyPan, onTap, viewportRef, tool]);

  return { panX, panY };
}
