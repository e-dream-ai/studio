import {
  MORPH_ALGORITHM,
  MORPH_FPS,
  MORPH_MAX_KEYFRAMES,
  MORPH_MIN_KEYFRAMES,
  type MorphKeyframe,
  type MorphSettings,
  type MorphTake,
  type MorphTakeKeyframe,
} from "@/constants/morph-options";

export interface MorphTransition {
  from: MorphKeyframe;
  to: MorphKeyframe;
  fromIndex: number;
  toIndex: number;
  closesLoop: boolean;
}

export const morphTransitions = (
  keyframes: readonly MorphKeyframe[],
  loop: boolean,
): MorphTransition[] => {
  if (keyframes.length < MORPH_MIN_KEYFRAMES) return [];
  return keyframes.flatMap((from, fromIndex) => {
    const closesLoop = fromIndex === keyframes.length - 1;
    if (closesLoop && !loop) return [];
    const toIndex = closesLoop ? 0 : fromIndex + 1;
    const to = keyframes[toIndex];
    return to ? [{ from, to, fromIndex, toIndex, closesLoop }] : [];
  });
};

export const isMorphReady = (keyframes: readonly MorphKeyframe[]): boolean =>
  keyframes.length >= MORPH_MIN_KEYFRAMES &&
  keyframes.length <= MORPH_MAX_KEYFRAMES &&
  keyframes.every((keyframe) => keyframe.dreamUuid);

export interface MorphAlgoParams {
  infinidream_algorithm: typeof MORPH_ALGORITHM;
  images: string[];
  prompt?: string;
  prompts?: string[];
  audio_prompt: string;
  width: number;
  height: number;
  length: number;
  loop: boolean;
  seed: number;
  turbo: boolean;
  realism: boolean;
  motion_strength: number;
}

const promptFields = (
  keyframes: readonly MorphKeyframe[],
  settings: MorphSettings,
): Pick<MorphAlgoParams, "prompt" | "prompts"> => {
  if (settings.promptMode === "shared") {
    return { prompt: settings.prompt.trim() };
  }
  const prompts = morphTransitions(keyframes, settings.loop).map(({ from }) =>
    from.prompt.trim(),
  );
  return prompts.some(Boolean) ? { prompts } : { prompt: "" };
};

export const buildMorphAlgoParams = (
  keyframes: readonly MorphKeyframe[],
  settings: MorphSettings,
): MorphAlgoParams => ({
  infinidream_algorithm: MORPH_ALGORITHM,
  images: keyframes.flatMap(({ dreamUuid }) => (dreamUuid ? [dreamUuid] : [])),
  ...promptFields(keyframes, settings),
  audio_prompt: settings.audioPrompt.trim(),
  width: settings.width,
  height: settings.height,
  length: settings.length,
  loop: settings.loop,
  seed: settings.seed,
  turbo: settings.turbo,
  realism: settings.realism,
  motion_strength: settings.motionStrength,
});

export const firstMorphPromptOf = (
  keyframes: readonly Pick<MorphKeyframe, "prompt">[],
  settings: MorphSettings,
): string =>
  settings.promptMode === "shared"
    ? settings.prompt.trim()
    : keyframes.find(({ prompt }) => prompt.trim())?.prompt.trim() ?? "";

export const toTakeKeyframes = (
  keyframes: readonly MorphKeyframe[],
): MorphTakeKeyframe[] =>
  keyframes.map(({ id, dreamUuid, imageUrl, name, prompt }) => ({
    id,
    dreamUuid,
    imageUrl,
    name,
    prompt,
  }));

export const morphPlaylistDreams = (takes: readonly MorphTake[]): string[] => [
  ...new Set(
    takes
      .filter((take) => take.status === "processed")
      .sort((a, b) => a.createdAt - b.createdAt)
      .map((take) => take.dreamUuid),
  ),
];

export const secondsPerTransition = (length: number): string =>
  (length / MORPH_FPS).toFixed(1);
