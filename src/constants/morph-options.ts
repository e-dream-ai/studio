import { RANDOM_SEED } from "./seed-options";

export const MORPH_ALGORITHM = "minimax-h3-animatediff-lora";

export const MORPH_MIN_KEYFRAMES = 2;
export const MORPH_MAX_KEYFRAMES = 8;
export const MORPH_FPS = 24;
export const MORPH_MAX_PROMPT_LENGTH = 4000;
export const MORPH_MOTION_RANGE = { min: 0, max: 2, step: 0.01 } as const;
export const MORPH_TAKE_LIMIT = 30;

export const MORPH_LENGTHS = [56, 73, 90, 107, 124] as const;

export type MorphLength = (typeof MORPH_LENGTHS)[number];

export const isMorphLength = (value: number): value is MorphLength =>
  MORPH_LENGTHS.some((length) => length === value);

export const MORPH_SIZES = [
  "576x768",
  "576x1024",
  "768x768",
  "768x576",
  "1024x576",
  "1344x768",
] as const;

export type MorphPromptMode = "shared" | "perTransition";

export interface MorphKeyframe {
  id: string;
  dreamUuid?: string;
  imageUrl: string;
  name: string;
  prompt: string;
  uploadStatus?: "uploading" | "failed";
  uploadProgress?: number;
}

export interface MorphSettings {
  promptMode: MorphPromptMode;
  prompt: string;
  audioPrompt: string;
  width: number;
  height: number;
  length: MorphLength;
  loop: boolean;
  seed: number;
  turbo: boolean;
  realism: boolean;
  motionStrength: number;
}

export type MorphTakeStatus = "queue" | "processing" | "processed" | "failed";

export type MorphTakeKeyframe = Pick<
  MorphKeyframe,
  "id" | "dreamUuid" | "imageUrl" | "name" | "prompt"
>;

export interface MorphTake {
  dreamUuid: string;
  status: MorphTakeStatus;
  progress?: number;
  createdAt: number;
  keyframes: MorphTakeKeyframe[];
  settings: MorphSettings;
}

export const DEFAULT_MORPH_SETTINGS: MorphSettings = {
  promptMode: "shared",
  prompt: "",
  audioPrompt: "",
  width: 576,
  height: 768,
  length: 56,
  loop: true,
  seed: RANDOM_SEED,
  turbo: true,
  realism: true,
  motionStrength: 0.78,
};
