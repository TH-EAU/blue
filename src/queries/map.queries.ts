import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { mapKeys } from "./keys";
import { mapService } from "../services/map.service";
import type { MapCell } from "../types";

export function useMapCells(gameId: string | null) {
  return useQuery({
    queryKey: gameId ? mapKeys.byGame(gameId) : ["mapCells", "none"],
    queryFn: () => mapService.getAllCells(gameId!),
    enabled: !!gameId,
    staleTime: Infinity,
  });
}

export function useUpdateCell(gameId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (cell: MapCell) => mapService.putCell(gameId, cell),
    onSuccess: (_data, cell) => {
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
