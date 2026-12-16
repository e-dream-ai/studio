import { useMemo } from "react";
import { ArrowRight, Repeat } from "lucide-react";
import { useMorphStore } from "@/stores/morph.store";
import {
  MORPH_MAX_PROMPT_LENGTH,
  type MorphKeyframe,
  type MorphPromptMode,
} from "@/constants/morph-options";
import { useMorphKeyframeImage } from "../hooks/useMorphKeyframeImage";
import { morphTransitions, type MorphTransition } from "../utils/morph-params";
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
  PromptHeader,
  PromptPair,
  PromptRow,
  TransitionPromptInput,
} from "./morph-app.styled";

const PROMPT_MODES: readonly { mode: MorphPromptMode; label: string }[] = [
  { mode: "shared", label: "One prompt" },
  { mode: "perTransition", label: "One per transition" },
];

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
        onChange={(event) =>
          useMorphStore
            .getState()
            .updateKeyframe(from.id, { prompt: event.target.value })
        }
      />
    </PromptRow>
  );
}

function TransitionPrompts() {
  const keyframes = useMorphStore((s) => s.keyframes);
  const loop = useMorphStore((s) => s.settings.loop);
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
  const prompt = useMorphStore((s) => s.settings.prompt);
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
  const promptMode = useMorphStore((s) => s.settings.promptMode);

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
      </PromptHeader>
      {promptMode === "shared" ? <SharedPrompt /> : <TransitionPrompts />}
      <FieldHint>Leave blank to use the images alone.</FieldHint>
    </section>
  );
}
