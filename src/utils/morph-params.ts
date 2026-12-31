import {
  MORPH_ALGORITHM,
  MORPH_FPS,
  MORPH_MAX_KEYFRAMES,
  MORPH_MIN_KEYFRAMES,
  type MorphClip,
  type MorphKeyframe,
  type MorphSettings,
  type MorphTake,
  type MorphTakeKeyframe,
} from "@/constants/morph-options";
import { nameFromMorphPrompt } from "./morph-presets";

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
  keyframes.every((keyframe) => keyframe.dreamUuid && !keyframe.uploadStatus);

export interface MorphAlgoParams {
  infinidream_algorithm: typeof MORPH_ALGORITHM;
  images: string[];
  prompt?: string;
  prompts?: string[];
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
    : (keyframes.find(({ prompt }) => prompt.trim())?.prompt.trim() ?? "");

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

const algoKey = ({
  keyframes,
  settings,
}: Pick<MorphClip, "keyframes" | "settings">) =>
  JSON.stringify(buildMorphAlgoParams(keyframes, settings));

/** Whether the clip was never rendered as it is now, or that render failed. */
export const isMorphClipBehind = (clip: MorphClip): boolean => {
  const newest = clip.takes[0];
  return (
    !newest || newest.status === "failed" || algoKey(newest) !== algoKey(clip)
  );
};

/** The clips "Render all" starts: ready, and new or edited. */
export const morphClipsToRender = (clips: readonly MorphClip[]): MorphClip[] =>
  clips.filter(
    (clip) => isMorphReady(clip.keyframes) && isMorphClipBehind(clip),
  );

/** The clip's take for the playlist: the picked one, until a newer one is done. */
export const chosenMorphTake = ({
  takes,
  picked,
}: MorphClip): MorphTake | undefined => {
  const finished = takes
    .filter((take) => take.status === "processed")
    .sort((a, b) => b.createdAt - a.createdAt);
  const newest = finished[0];
  if (!picked || !newest || newest.createdAt > picked.at) return newest;
  return finished.find((take) => take.dreamUuid === picked.dreamUuid) ?? newest;
};

export const clipPlaylistDreams = (clip: MorphClip): string[] => {
  const chosen = chosenMorphTake(clip)?.dreamUuid;
  const kept = new Set(clip.keptTakes);
  return clip.takes
    .filter(
      ({ status, dreamUuid }) =>
        status === "processed" && (dreamUuid === chosen || kept.has(dreamUuid)),
    )
    .sort((a, b) => a.createdAt - b.createdAt)
    .map((take) => take.dreamUuid);
};

/** The dreams the playlist should hold, in clip order. */
export const morphPlaylistDreams = (clips: readonly MorphClip[]): string[] => [
  ...new Set(clips.flatMap(clipPlaylistDreams)),
];

/** Looping takes whose dreams don't say so yet, by dream. */
export const unmarkedMorphLoops = (clips: readonly MorphClip[]): string[] =>
  clips.flatMap(({ takes }) =>
    takes.flatMap(({ dreamUuid, settings, status, loopMarked }) =>
      settings.loop && !loopMarked && status !== "failed" ? [dreamUuid] : [],
    ),
  );

/**
 * Names for clips, in order: their preset or first words, numbered when an
 * earlier clip has the same name. Without a prompt, the place in the list.
 */
export const morphClipNames = (clips: readonly MorphClip[]): string[] => {
  const used = new Set<string>();
  return clips.map(({ keyframes, settings }, index) => {
    const base = nameFromMorphPrompt(firstMorphPromptOf(keyframes, settings));
    let name = base || `Dream ${index + 1}`;
    for (let n = 2; base && used.has(name); n++) name = `${base} ${n}`;
    used.add(name);
    return name;
  });
};

export const secondsPerTransition = (length: number): string =>
  (length / MORPH_FPS).toFixed(1);

export const morphTakeStatusText = ({
  status,
  progress,
  ingesting,
}: Pick<MorphTake, "status" | "progress" | "ingesting">): string => {
  if (status === "queue") return "Queued";
  if (status === "processed") return "Done";
  if (status === "failed") return "Failed";
  const label = ingesting ? "Ingesting" : "Rendering";
  // Rounded down: a render holds at 99.9% while its video is put together.
  return progress == null ? label : `${label} ${Math.floor(progress)}%`;
};
