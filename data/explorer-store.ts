import { create } from "zustand";

export type RouteId = "machame" | "lemosho";

type LayerState = {
  contours: boolean;
  climate: boolean;
  camps: boolean;
  satellite: boolean;
};

type ExplorerState = {
  activeRoute: RouteId;
  progress: number;
  layers: LayerState;
  setActiveRoute: (route: RouteId) => void;
  setProgress: (progress: number) => void;
  setLayer: (layer: keyof LayerState, enabled: boolean) => void;
};

export const useExplorerStore = create<ExplorerState>((set) => ({
  activeRoute: "machame",
  progress: 0.38,
  layers: {
    contours: true,
    climate: false,
    camps: true,
    satellite: false,
  },
  setActiveRoute: (activeRoute) => set({ activeRoute }),
  setProgress: (progress) =>
    set({ progress: Math.max(0, Math.min(1, progress)) }),
  setLayer: (layer, enabled) =>
    set((state) => ({ layers: { ...state.layers, [layer]: enabled } })),
}));
