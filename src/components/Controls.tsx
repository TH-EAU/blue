import { Group, Button, ActionIcon, Tooltip } from "@mantine/core";
import {
  IconPlayerPlay,
  IconPlayerPause,
  IconPlayerSkipForward,
  IconRefresh,
  IconMap,
  IconPalette,
} from "@tabler/icons-react";
import { useSessionStore } from "../store/session.store";

interface ControlsProps {
  onStep: () => void;
  onReset: () => void;
}

export function Controls({ onStep, onReset }: ControlsProps) {
  const { isPlaying, setPlaying, viewMode, setViewMode } = useSessionStore();

  return (
    <Group gap="xs">
      <Button
        size="xs"
        variant={isPlaying ? "filled" : "light"}
        leftSection={
          isPlaying ? (
            <IconPlayerPause size={14} />
          ) : (
            <IconPlayerPlay size={14} />
          )
        }
        onClick={() => setPlaying(!isPlaying)}
      >
        {isPlaying ? "Pause" : "Play"}
      </Button>
      <Tooltip label="Avancer d'un tour">
        <ActionIcon
          variant="light"
          size="sm"
          onClick={onStep}
          disabled={isPlaying}
        >
          <IconPlayerSkipForward size={14} />
        </ActionIcon>
      </Tooltip>
      <Tooltip label="Nouvelle île">
        <ActionIcon variant="light" size="sm" color="red" onClick={onReset}>
          <IconRefresh size={14} />
        </ActionIcon>
      </Tooltip>
      <Tooltip label={viewMode === "color" ? "Vue relief" : "Vue couleur"}>
        <ActionIcon
          variant={viewMode === "topo" ? "filled" : "light"}
          size="sm"
          onClick={() => setViewMode(viewMode === "color" ? "topo" : "color")}
        >
          {viewMode === "color" ? (
            <IconMap size={14} />
          ) : (
            <IconPalette size={14} />
          )}
        </ActionIcon>
      </Tooltip>
    </Group>
  );
}
