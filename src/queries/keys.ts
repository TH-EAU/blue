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
