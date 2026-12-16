import { useId } from "react";
import { useMorphStore } from "@/stores/morph.store";
import {
  MORPH_LENGTHS,
  MORPH_MAX_PROMPT_LENGTH,
  MORPH_MOTION_RANGE,
  MORPH_SIZES,
  isMorphLength,
  type MorphSettings,
} from "@/constants/morph-options";
import { RANDOM_SEED } from "@/constants/seed-options";
import { parseSize } from "@/constants/size-options";
import { useMorphGeneration } from "../hooks/useMorphGeneration";
import { useSeedInput } from "../hooks/useSeedInput";
import { isMorphReady, secondsPerTransition } from "../utils/morph-params";
import {
  DeforumPanel,
  Section,
  SmallButton,
  TextInput,
} from "./deforum-app.styled";
import {
  Bounds,
  Fill,
  Head,
  Rail,
  Slider,
  Track,
  Value,
} from "./guidance-field.styled";
import {
  AdvancedDetails,
  AdvancedSummary,
  FieldGroup,
  FieldLabel,
  FieldRow,
  GenerateButton,
  Select,
} from "./transition-settings-panel.styled";
import {
  ControlGrid,
  MotionField,
  RenderBar,
  RenderSummary,
  SoundInput,
  SettingsGrid,
  Toggle,
  ToggleHint,
  WideField,
} from "./morph-app.styled";
import { MorphPromptSection } from "./morph-prompt-section";
import { SizeSelect } from "./size-select";

const setSettings = (patch: Partial<MorphSettings>) =>
  useMorphStore.getState().setSettings(patch);

function SoundField() {
  const id = useId();
  const audioPrompt = useMorphStore((s) => s.settings.audioPrompt);
  return (
    <WideField>
      <FieldLabel htmlFor={id}>Sound</FieldLabel>
      <SoundInput
        id={id}
        placeholder="Describe the sound"
        maxLength={MORPH_MAX_PROMPT_LENGTH}
        value={audioPrompt}
        onChange={(event) => setSettings({ audioPrompt: event.target.value })}
      />
    </WideField>
  );
}

function SizeField() {
  const size = useMorphStore((s) => `${s.settings.width}x${s.settings.height}`);
  return (
    <FieldGroup>
      <FieldLabel>Size</FieldLabel>
      <SizeSelect
        value={size}
        options={MORPH_SIZES}
        onChange={(next) => {
          const picked = parseSize(next);
          if (picked) setSettings(picked);
        }}
      />
    </FieldGroup>
  );
}

function LengthField() {
  const id = useId();
  const length = useMorphStore((s) => s.settings.length);
  return (
    <FieldGroup>
      <FieldLabel htmlFor={id}>Frames per transition</FieldLabel>
      <Select
        id={id}
        value={length}
        onChange={(event) => {
          const next = Number(event.target.value);
          if (isMorphLength(next)) setSettings({ length: next });
        }}
      >
        {MORPH_LENGTHS.map((frames) => (
          <option key={frames} value={frames}>
            {frames} frames, up to {secondsPerTransition(frames)} s
          </option>
        ))}
      </Select>
    </FieldGroup>
  );
}

function MotionStrengthField() {
  const id = useId();
  const motionStrength = useMorphStore((s) => s.settings.motionStrength);
  const { min, max, step } = MORPH_MOTION_RANGE;
  return (
    <MotionField>
      <Head>
        <FieldLabel htmlFor={id}>Morph strength</FieldLabel>
        <Value aria-hidden="true">{motionStrength.toFixed(2)}</Value>
      </Head>
      <Rail>
        <Track $notches={4} />
        <Fill $percent={((motionStrength - min) / (max - min)) * 100} />
        <Slider
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={motionStrength}
          onChange={(event) =>
            setSettings({ motionStrength: Number(event.target.value) })
          }
        />
      </Rail>
      <Bounds>
        <span>Closer to images</span>
        <span>Morphs freely</span>
      </Bounds>
    </MotionField>
  );
}

function SeedField() {
  const id = useId();
  const seed = useMorphStore((s) => s.settings.seed);
  const seedInput = useSeedInput(seed, (next) => setSettings({ seed: next }));
  return (
    <FieldGroup>
      <FieldLabel htmlFor={id}>Seed ({RANDOM_SEED} random)</FieldLabel>
      <FieldRow style={{ gap: 6, flexWrap: "nowrap" }}>
        <TextInput id={id} style={{ width: "100%" }} {...seedInput} />
        <SmallButton
          type="button"
          disabled={seed === RANDOM_SEED}
          title="Pick a new seed for every render"
          onClick={() => setSettings({ seed: RANDOM_SEED })}
        >
          Random
        </SmallButton>
      </FieldRow>
    </FieldGroup>
  );
}

interface ToggleFieldProps {
  field: "turbo" | "realism";
  label: string;
  hint: string;
}

function ToggleField({ field, label, hint }: ToggleFieldProps) {
  const checked = useMorphStore((s) => s.settings[field]);
  return (
    <Toggle>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => setSettings({ [field]: event.target.checked })}
      />
      <span>
        {label}
        <ToggleHint>{hint}</ToggleHint>
      </span>
    </Toggle>
  );
}

function AdvancedSettings() {
  return (
    <Section>
      <AdvancedDetails>
        <AdvancedSummary>Advanced</AdvancedSummary>
        <SettingsGrid>
          <SeedField />
          <ToggleField
            field="turbo"
            label="Fast render"
            hint="8 steps when on, 20 when off."
          />
          <ToggleField
            field="realism"
            label="Realism"
            hint="Adds photographic detail."
          />
        </SettingsGrid>
      </AdvancedDetails>
    </Section>
  );
}

function MorphRenderBar() {
  const { render, isSubmitting } = useMorphGeneration();
  const ready = useMorphStore((s) => isMorphReady(s.keyframes));
  const disabled = isSubmitting || !ready;

  return (
    <Section>
      <RenderBar>
        {ready ? (
          <RenderSummary>
            Each render adds a new take to the playlist when it finishes.
          </RenderSummary>
        ) : null}
        <GenerateButton
          type="button"
          $disabled={disabled}
          disabled={disabled}
          onClick={() => render()}
        >
          {isSubmitting ? "Starting" : "Render"}
        </GenerateButton>
      </RenderBar>
    </Section>
  );
}

export function MorphSettingsPanel() {
  return (
    <DeforumPanel>
      <MorphPromptSection />
      <SoundField />
      <Section>
        <ControlGrid>
          <SizeField />
          <LengthField />
          <MotionStrengthField />
        </ControlGrid>
      </Section>
      <AdvancedSettings />
      <MorphRenderBar />
    </DeforumPanel>
  );
}
