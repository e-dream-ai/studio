import { describe, expect, it } from "vitest";
import {
  MORPH_PRESET_GROUPS,
  morphPresetName,
  morphPresetPrompt,
  nameFromMorphPrompt,
} from "@/utils/morph-presets";
import { MORPH_MAX_PROMPT_LENGTH } from "@/constants/morph-options";

const presets = MORPH_PRESET_GROUPS.flatMap((group) => group.presets);

describe("morph presets", () => {
  it("fill a prompt H3 accepts, and are recognized from it", () => {
    expect(presets.length).toBeGreaterThan(0);
    for (const { name } of presets) {
      const prompt = morphPresetPrompt(name) ?? "";
      expect(prompt.length).toBeGreaterThan(0);
      expect(prompt.length).toBeLessThanOrEqual(MORPH_MAX_PROMPT_LENGTH);
      expect(morphPresetName(prompt)).toBe(name);
    }
  });

  it("name a video until its prompt is edited", () => {
    const prompt = morphPresetPrompt("Kaleidoscope") ?? "";
    expect(nameFromMorphPrompt(prompt)).toBe("Kaleidoscope");
    expect(morphPresetName(`${prompt} In blue.`)).toBe("");
    expect(nameFromMorphPrompt(`${prompt} In blue.`)).not.toBe("Kaleidoscope");
  });
});
