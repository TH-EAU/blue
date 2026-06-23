import { SegmentedControl, Stack, Text } from "@mantine/core";
import { useSessionStore } from "../store/session.store";
import type { ToolType } from "../types/game";

const TOOLS: Array<{ value: ToolType; label: string; hint: string }> = [
  { value: "pan", label: "✋ Déplacer", hint: "Glisser pour naviguer · Molette pour zoomer" },
  { value: "road", label: "🛤 Route", hint: "Coût variable selon le terrain" },
  { value: "clear", label: "🪓 Défricher", hint: "+2🪵 par cellule" },
  { value: "farm", label: "🌾 Champ", hint: "5🪵 · sol libre requis" },
  { value: "quarry", label: "⛏ Carrière", hint: "8🪵 · falaise + route" },
  {
    value: "demolish",
    label: "🔨 Démolir",
    hint: "Supprime routes et bâtiments",
  },
];

export function Toolbar() {
  const { tool, setTool } = useSessionStore();

  const current = TOOLS.find((t) => t.value === tool);

  return (
    <Stack gap={4}>
      <SegmentedControl
        value={tool}
        onChange={(v) => setTool(v as ToolType)}
        data={TOOLS.map((t) => ({ value: t.value, label: t.label }))}
        size="xs"
        fullWidth
      />
      {current && (
        <Text size="xs" c="dimmed" ta="center">
          {current.hint}
        </Text>
      )}
    </Stack>
  );
}
