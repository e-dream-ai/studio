import { useMemo } from "react";
import { ArrowRight, Repeat } from "lucide-react";
import { selectActiveClip, useMorphStore } from "@/stores/morph.store";
import {
  MORPH_MAX_PROMPT_LENGTH,
  type MorphKeyframe,
  type MorphPromptMode,
} from "@/constants/morph-options";
import { useMorphKeyframeImage } from "../hooks/useMorphKeyframeImage";
import { morphTransitions, type MorphTransition } from "../utils/morph-params";
import {
  MORPH_PRESET_GROUPS,
  morphPresetName,
  morphPresetPrompt,
} from "../utils/morph-presets";
import { ROW_THUMB } from "../utils/sized-image";
import {
  PromptList,
  SectionTitle,
  SegmentButton,
  SegmentedControl,
} from "./deforum-app.styled";
import { FieldHint, PromptTextarea } from "./transition-settings-panel.styled";
import {
  PairThumb,
  PresetSelect,
  PromptHeader,
  PromptPair,
  PromptRow,
  TransitionPromptInput,
} from "./morph-app.styled";

const PROMPT_MODES: readonly { mode: MorphPromptMode; label: string }[] = [
  { mode: "shared", label: "One prompt" },
  { mode: "perTransition", label: "One per transition" },
];

/**
 * Fills the prompt from a ready-made one. It shows the preset the prompt still
 * matches, or Custom once it has been edited; nothing else is stored.
 */
function PresetPicker({
  label,
  prompt,
  onPick,
}: {
  label: string;
  prompt: string;
  onPick: (prompt: string) => void;
}) {
  return (
    <PresetSelect
      aria-label={label}
      value={morphPresetName(prompt)}
      onChange={(event) => {
        const picked = morphPresetPrompt(event.target.value);
        if (picked) onPick(picked);
      }}
    >
      <option value="">{prompt.trim() ? "Custom" : "Presets"}</option>
      {MORPH_PRESET_GROUPS.map((group) => (
        <optgroup key={group.id} label={group.label}>
          {group.presets.map(({ name }) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </optgroup>
      ))}
    </PresetSelect>
  );
}

function PairImage({
  keyframe,
  number,
}: {
  keyframe: MorphKeyframe;
  number: number;
}) {
  const image = useMorphKeyframeImage(keyframe, ROW_THUMB);
  return (
    <PairThumb>
      {image.src ? (
        <img src={image.src} alt="" onError={image.onError} />
      ) : (
        number
      )}
    </PairThumb>
  );
}

function TransitionPrompt({
  from,
  to,
  fromIndex,
  toIndex,
  closesLoop,
}: MorphTransition) {
  const label = `Image ${fromIndex + 1} to image ${toIndex + 1}`;
  const setPrompt = (prompt: string) =>
    useMorphStore.getState().updateKeyframe(from.id, { prompt });
  return (
    <PromptRow>
      <PromptPair title={closesLoop ? `${label}, closing the loop` : label}>
        <PairImage keyframe={from} number={fromIndex + 1} />
        {closesLoop ? (
          <Repeat size={14} strokeWidth={2.2} aria-hidden="true" />
        ) : (
          <ArrowRight size={14} strokeWidth={2.2} aria-hidden="true" />
        )}
        <PairImage keyframe={to} number={toIndex + 1} />
      </PromptPair>
      <TransitionPromptInput
        aria-label={`Prompt, ${label.toLowerCase()}`}
        placeholder={label}
        maxLength={MORPH_MAX_PROMPT_LENGTH}
        value={from.prompt}
        onChange={(event) => setPrompt(event.target.value)}
      />
      <PresetPicker
        label={`Preset, ${label.toLowerCase()}`}
        prompt={from.prompt}
        onPick={setPrompt}
      />
    </PromptRow>
  );
}

function TransitionPrompts() {
  const keyframes = useMorphStore((s) => selectActiveClip(s).keyframes);
  const loop = useMorphStore((s) => selectActiveClip(s).settings.loop);
  const transitions = useMemo(
    () => morphTransitions(keyframes, loop),
    [keyframes, loop],
  );

  if (transitions.length === 0) {
    return <FieldHint>Add two images to write transition prompts.</FieldHint>;
  }
  return (
    <PromptList>
      {transitions.map((transition) => (
        <TransitionPrompt key={transition.from.id} {...transition} />
      ))}
    </PromptList>
  );
}

function SharedPrompt() {
  const prompt = useMorphStore((s) => selectActiveClip(s).settings.prompt);
  return (
    <PromptTextarea
      aria-label="Prompt for every transition"
      placeholder="Describe the motion and mood"
      maxLength={MORPH_MAX_PROMPT_LENGTH}
      value={prompt}
      onChange={(event) =>
        useMorphStore.getState().setSettings({ prompt: event.target.value })
      }
    />
  );
}

export function MorphPromptSection() {
  const prompt = useMorphStore((s) => selectActiveClip(s).settings.prompt);
  const promptMode = useMorphStore(
    (s) => selectActiveClip(s).settings.promptMode,
  );

  return (
    <section>
      <PromptHeader>
        <SectionTitle>Prompt</SectionTitle>
        <SegmentedControl role="group" aria-label="How prompts are written">
          {PROMPT_MODES.map(({ mode, label }) => (
            <SegmentButton
              key={mode}
              type="button"
              aria-pressed={promptMode === mode}
              $active={promptMode === mode}
              onClick={() =>
                useMorphStore.getState().setSettings({ promptMode: mode })
              }
            >
              {label}
            </SegmentButton>
          ))}
        </SegmentedControl>
        {promptMode === "shared" ? (
          <PresetPicker
            label="Preset for every transition"
            prompt={prompt}
            onPick={(next) =>
              useMorphStore.getState().setSettings({ prompt: next })
            }
          />
        ) : null}
      </PromptHeader>
      {promptMode === "shared" ? <SharedPrompt /> : <TransitionPrompts />}
      <FieldHint>Leave blank to use the images alone.</FieldHint>
    </section>
  );
}
