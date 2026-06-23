import { Group, Badge } from "@mantine/core";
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
