import { ACTION_PRESETS } from "@/constants/action-presets";
import { PRESET_GROUPS } from "@/constants/preset-packs";
import { TRANSITION_PRESETS } from "@/constants/transition-presets";
import { nameFromPrompt } from "./project-names";

/** The flow's presets that work with any model: a prompt and no LoRA. */
const PRESETS = [...ACTION_PRESETS, ...TRANSITION_PRESETS]
  .filter(({ model }) => model === "all")
  .flatMap(({ name, group, actions }) =>
    actions.slice(0, 1).map(({ prompt }) => ({ name, group, prompt })),
  );

/** Grouped as in the flow's Preset menu. */
export const MORPH_PRESET_GROUPS = PRESET_GROUPS.map(({ id, label }) => ({
  id,
  label,
  presets: PRESETS.filter(({ group }) => group === id),
}));

export const morphPresetPrompt = (name: string): string | undefined =>
  PRESETS.find((preset) => preset.name === name)?.prompt;

/** What a project's first dream starts from, as a new flow does. */
export const DEFAULT_MORPH_PROMPT = morphPresetPrompt("Abstract") ?? "";

/** The preset a prompt still matches, or "" once it has been edited. */
export const morphPresetName = (prompt: string): string =>
  PRESETS.find((preset) => preset.prompt === prompt.trim())?.name ?? "";

/** A short name for a prompt: its preset's, or its first few words. */
export const nameFromMorphPrompt = (prompt: string | undefined): string =>
  morphPresetName(prompt ?? "") || nameFromPrompt(prompt);
