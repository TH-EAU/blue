import { create } from "zustand";
import type { ToolType, ViewMode } from "../types/game";

interface SessionState {
  currentGameId: string | null;
  tool: ToolType;
  viewMode: ViewMode;
  isPlaying: boolean;
  panX: number;
  panY: number;
  zoom: number;
  infoMessage: string;

  setGameId: (id: string | null) => void;
  setTool: (tool: ToolType) => void;
  setViewMode: (mode: ViewMode) => void;
  setPlaying: (playing: boolean) => void;
  setPan: (x: number, y: number) => void;
  setZoom: (z: number) => void;
  setInfo: (msg: string) => void;
}

export const useSessionStore = create<SessionState>((set) => ({
  currentGameId: null,
  tool: "pan",
  viewMode: "color",
  isPlaying: false,
  panX: 0,
  panY: 0,
  zoom: 1,
  infoMessage: "",

  setGameId: (id) => set({ currentGameId: id }),
  setTool: (tool) => set({ tool }),
  setViewMode: (viewMode) => set({ viewMode }),
  setPlaying: (isPlaying) => set({ isPlaying }),
  setPan: (panX, panY) => set({ panX, panY }),
  setZoom: (zoom) => set({ zoom: Math.min(3, Math.max(0.5, zoom)) }),
  setInfo: (infoMessage) => set({ infoMessage }),
}));
