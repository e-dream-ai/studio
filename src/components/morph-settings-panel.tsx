import { useId, useMemo } from "react";
import { selectActiveClip, useMorphStore } from "@/stores/morph.store";
import {
  MORPH_LENGTHS,
  MORPH_MOTION_RANGE,
  MORPH_SIZES,
  isMorphLength,
  type MorphSettings,
} from "@/constants/morph-options";
import { RANDOM_SEED } from "@/constants/seed-options";
import { parseSize } from "@/constants/size-options";
import { useMorphGeneration } from "../hooks/useMorphGeneration";
import { useSeedInput } from "../hooks/useSeedInput";
import {
  isMorphReady,
  morphClipsToRender,
  secondsPerTransition,
} from "../utils/morph-params";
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
  SettingsFooter,
  RenderAllButton,
  SettingsGrid,
  Toggle,
  ToggleHint,
} from "./morph-app.styled";
import { MorphPromptSection } from "./morph-prompt-section";
import { SizeSelect } from "./size-select";

const setSettings = (patch: Partial<MorphSettings>) =>
  useMorphStore.getState().setSettings(patch);

function SizeField() {
  const size = useMorphStore((s) => {
    const { width, height } = selectActiveClip(s).settings;
    return `${width}x${height}`;
  });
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
  const length = useMorphStore((s) => selectActiveClip(s).settings.length);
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
  const motionStrength = useMorphStore(
    (s) => selectActiveClip(s).settings.motionStrength,
  );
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
  const seed = useMorphStore((s) => selectActiveClip(s).settings.seed);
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
  const checked = useMorphStore((s) => selectActiveClip(s).settings[field]);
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
  );
}

function MorphRenderBar() {
  const { render, isSubmitting } = useMorphGeneration();
  const clips = useMorphStore((s) => s.clips);
  const active = useMorphStore(selectActiveClip);
  const ready = isMorphReady(active.keyframes);
  const disabled = isSubmitting || !ready;
  const pending = useMemo(() => morphClipsToRender(clips), [clips]);

  return (
    <RenderBar>
      {ready ? (
        <RenderSummary>
          The newest finished take goes in the playlist, unless you pick
          another.
        </RenderSummary>
      ) : null}
      {clips.length > 1 ? (
        <RenderAllButton
          type="button"
          disabled={isSubmitting || pending.length === 0}
          title="Render every dream that is new or edited since its last render"
          onClick={() => void render(pending)}
        >
          Render all ({pending.length})
        </RenderAllButton>
      ) : null}
      <GenerateButton
        type="button"
        $disabled={disabled}
        disabled={disabled}
        onClick={() => void render([active])}
      >
        {isSubmitting ? "Starting" : "Render"}
      </GenerateButton>
    </RenderBar>
  );
}

export function MorphSettingsPanel() {
  return (
    <DeforumPanel>
      <MorphPromptSection />
      <Section>
        <ControlGrid>
          <SizeField />
          <LengthField />
          <MotionStrengthField />
        </ControlGrid>
      </Section>
      <SettingsFooter>
        <AdvancedSettings />
        <MorphRenderBar />
      </SettingsFooter>
    </DeforumPanel>
  );
}
