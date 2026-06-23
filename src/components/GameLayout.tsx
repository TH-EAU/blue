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
