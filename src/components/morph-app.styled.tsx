import styled, { css } from "styled-components";
import {
  FLOW,
  flowFadeSlideUp,
} from "@infinidream/shared/constants/flow-theme.constants";
import { StudioFrame } from "../studio.page.styled";
import {
  ClipMeta,
  ClipName,
  EmptyState,
  PreviewColumn,
  Section,
  SectionHeader,
  SegmentedControl,
  SmallButton,
  TextInput,
} from "./deforum-app.styled";
import {
  CardImage,
  CardWrapper,
  DeleteButton,
  FailedOverlay,
  UploadOverlay,
} from "./reference-frame-card.styled";
import {
  StripContainer,
  StripControls,
  StripSection,
} from "./reference-frame-strip.styled";
import {
  NavButton,
  PreviewContainer,
  PreviewLabel,
} from "./segment-preview.styled";
import {
  Bounds,
  Field as SliderField,
  Head as SliderHead,
  Rail as SliderRail,
} from "./guidance-field.styled";
import {
  AdvancedDetails,
  FieldLabel,
  PanelSubtitle,
  PromptTextarea,
  Select,
} from "./transition-settings-panel.styled";

export const MorphFrame = styled(StudioFrame)`
  &
    :focus-visible:not(
      textarea,
      ${TextInput}, select,
      [aria-haspopup="listbox"]
    ) {
    outline: 2px solid ${FLOW.accent};
    outline-offset: 2px;
  }

  ${SegmentedControl} button:focus-visible {
    outline-offset: -2px;
  }

  input[type="checkbox"] {
    margin: 0;
    width: 16px;
    height: 16px;
    accent-color: ${FLOW.accent};
    cursor: pointer;
  }

  @media (prefers-reduced-motion: reduce) {
    &,
    & *,
    & *::before,
    & *::after {
      animation: none !important;
      transition: none !important;
    }
  }
`;

/** The dreams row, ruled off from the editor of the one that is open. */
export const DreamsSection = styled.section`
  border-bottom: 1px solid ${FLOW.border};
`;

export const PlaysLabel = styled.label`
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
  font-family: ${FLOW.fontFamily};
  font-size: 12px;
  color: ${FLOW.textDim};
`;

export const PlaysInput = styled(TextInput)`
  width: 44px;
  padding: 4px 6px;
  text-align: center;
  font-variant-numeric: tabular-nums;

  @media (max-width: 480px) {
    font-size: 16px;
  }
`;

export const KeyframeSection = styled(StripSection)`
  @media (max-width: 480px) {
    padding: 20px ${FLOW.insetNarrow};
  }
`;

export const KeyframeCount = styled.span`
  font-family: ${FLOW.fontFamily};
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: ${FLOW.textDim};
`;

export const Ribbon = styled(StripContainer)`
  padding: 4px;
  scroll-padding-inline: 4px;
`;

export const KeyframeCard = styled(CardWrapper)`
  box-sizing: content-box;
  height: 132px;
  border-width: 1px;
  background: ${FLOW.bgInput};
  cursor: ${(p) => (p.$uploading || p.$failed || p.$loop ? "default" : "grab")};
  animation: none;

  @media (max-width: 480px) {
    height: 100px;
  }

  ${UploadOverlay} {
    background: rgba(0, 0, 0, 0.65);
  }

  ${FailedOverlay} {
    backdrop-filter: none;
    background: rgba(0, 0, 0, 0.8);
    padding: 0 4px;
    text-align: center;
    letter-spacing: normal;
    text-transform: none;
  }

  ${(p) =>
    p.$loop &&
    css`
      opacity: 1;

      &,
      &:hover {
        border-color: ${FLOW.violet};
      }

      img {
        opacity: 0.5;
      }
    `}
`;

export const KeyframeImage = styled(CardImage)<{ $clickable?: boolean }>`
  object-fit: cover;
  user-select: none;
  -webkit-user-drag: none;
  cursor: ${(p) => (p.$clickable ? "pointer" : "inherit")};
`;

export const KeyframeName = styled.div`
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 8px;
  overflow-wrap: anywhere;
  text-align: center;
  font-family: ${FLOW.fontFamily};
  font-size: 11px;
  color: ${FLOW.textMuted};
`;

export const LoopMark = styled.span`
  position: absolute;
  left: 6px;
  bottom: 6px;
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: ${FLOW.bg};
  color: ${FLOW.violet};
`;

export const KeyframeRemove = styled(DeleteButton)`
  width: 24px;
  height: 24px;
  padding: 0;
  color: ${FLOW.textDim};

  &:focus-visible {
    opacity: 1;
  }

  &:hover {
    color: ${FLOW.error};
  }

  @media (hover: none) {
    opacity: 1;
    width: 30px;
    height: 30px;
  }
`;

export const Connector = styled.span`
  flex: 0 0 auto;
  display: flex;
  padding: 0 10px;
  color: ${FLOW.textMuted};
`;

export const AddRow = styled(StripControls)`
  margin-top: 16px;
  gap: 8px;
  overflow: visible;
  flex-wrap: wrap;
  padding: 0;

  label {
    margin-left: 8px;
  }

  @media (max-width: 560px) {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));

    button,
    label {
      justify-content: center;
      min-height: 40px;
      margin: 0;
      padding-inline: 4px;
    }

    button:first-child:nth-last-child(3) {
      grid-column: 1 / -1;
    }
  }
`;

export const StripHint = styled.p`
  margin: 12px 0 0;
  text-align: center;
  text-wrap: balance;
  font-family: ${FLOW.fontFamily};
  font-size: 12px;
  line-height: 1.5;
  color: ${FLOW.textMuted};
`;

export const MorphEmpty = styled(EmptyState)`
  padding: 16px 0 0;
  text-wrap: balance;
  line-height: 1.5;

  @media (max-width: 480px) {
    padding: 0;
  }
`;

export const SettingsFooter = styled(Section)`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: center;
  gap: 16px 40px;

  @media (max-width: 768px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

export const RenderBar = styled.div`
  display: flex;
  align-self: start;
  align-items: center;
  justify-content: flex-end;
  gap: 16px;

  @media (max-width: 768px) {
    grid-row: 1;
  }

  @media (max-width: 480px) {
    gap: 12px;

    button {
      min-height: 40px;
    }
  }
`;

export const RenderAllButton = styled(SmallButton)`
  flex-shrink: 0;
  min-height: 32px;
  padding-inline: 14px;
`;

export const RenderSummary = styled(PanelSubtitle)`
  line-height: 1.5;
  text-wrap: balance;
`;

export const PromptHeader = styled(SectionHeader)`
  flex-wrap: wrap;

  @media (max-width: 480px) {
    gap: 10px;

    ${SegmentedControl} {
      width: 100%;
    }

    button {
      flex: 1 1 auto;
      min-height: 40px;
      padding-inline: 6px;
    }
  }
`;

export const PresetSelect = styled(Select)`
  max-width: 220px;

  @media (max-width: 480px) {
    max-width: none;
    width: 100%;
    min-height: 40px;
  }
`;

export const PromptRow = styled.div`
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 12px;
  align-items: start;

  @media (max-width: 480px) {
    grid-template-columns: auto minmax(0, 1fr);
    gap: 8px;

    & > select {
      grid-column: 1 / -1;
    }
  }

  @media (max-width: 360px) {
    grid-template-columns: minmax(0, 1fr);
    gap: 4px;
  }
`;

export const PromptPair = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  height: 44px;
  color: ${FLOW.textMuted};
`;

export const PairThumb = styled.span`
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: ${FLOW.radiusSm};
  overflow: hidden;
  background: ${FLOW.bgInput};
  font-family: ${FLOW.fontFamily};
  font-size: 12px;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  @media (max-width: 480px) {
    width: 32px;
    height: 32px;
  }
`;

export const TransitionPromptInput = styled(PromptTextarea)`
  line-height: 22px;
  min-height: 44px;
  field-sizing: content;
`;

export const SettingsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px 20px;
  align-items: start;

  @media (max-width: 768px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @media (min-width: 561px) and (max-width: 1240px) {
    ${AdvancedDetails} & {
      grid-template-columns: repeat(2, minmax(0, 1fr));

      & > :first-child {
        grid-column: 1 / -1;
      }
    }
  }

  @media (max-width: 560px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

const LABEL_LINE = "16px";
const CONTROL_HEIGHT = "32px";

export const ControlGrid = styled(SettingsGrid)`
  ${FieldLabel} {
    line-height: ${LABEL_LINE};
  }

  select,
  button[aria-haspopup="listbox"] {
    height: ${CONTROL_HEIGHT};

    @media (max-width: 480px) {
      font-size: 16px;
      padding-block: 4px;
    }
  }
`;

export const MotionField = styled(SliderField)`
  width: auto;
  gap: 4px;

  @media (max-width: 768px) {
    grid-column: 1 / -1;
  }

  ${SliderHead} {
    align-items: flex-start;
    line-height: ${LABEL_LINE};
  }

  ${SliderRail} {
    margin-top: 0;
  }

  ${Bounds} {
    gap: 8px;
    font-family: ${FLOW.fontFamily};
    font-size: 11px;
  }
`;

export const Toggle = styled.label`
  display: flex;
  align-items: flex-start;
  gap: 10px;
  font-family: ${FLOW.fontFamily};
  font-size: 13px;
  line-height: 1.4;
  color: ${FLOW.text};
  cursor: pointer;

  input[type="checkbox"] {
    margin-top: 1px;
    flex-shrink: 0;
  }
`;

export const ToggleHint = styled.span`
  display: block;
  font-size: 11px;
  color: ${FLOW.textMuted};
`;

export const TakesSection = styled.section`
  display: grid;
  grid-template-columns: minmax(0, 4fr) minmax(0, 5fr);
  border-top: 1px solid ${FLOW.border};

  @media (max-width: 768px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

export const TakesPreview = styled(PreviewColumn)`
  display: grid;
  align-items: center;
  grid-template-columns: minmax(0, 1fr);
  overflow-wrap: anywhere;

  ${PreviewContainer} {
    align-self: start;
  }

  ${NavButton}:focus-visible {
    opacity: 1;
  }

  @media (hover: none) {
    ${NavButton} {
      opacity: 1;
    }
  }

  @media (max-width: 480px) {
    ${PreviewContainer} {
      padding: 20px ${FLOW.insetNarrow};
    }
  }
`;

export const TakesColumn = styled.div`
  container-type: inline-size;
  padding: 24px ${FLOW.inset};

  @media (max-width: 480px) {
    padding: 20px ${FLOW.insetNarrow};
  }
`;

export const TakesTitle = styled(PreviewLabel).attrs({ as: "h3" })`
  margin: 0 0 14px;
`;

export const TakeList = styled.ul`
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
  max-height: 420px;
  overflow-y: auto;
`;

export const TakeRow = styled.li<{ $current: boolean }>`
  position: relative;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 8px 12px;
  align-items: center;
  padding: 10px;
  border: 1px solid ${(p) => (p.$current ? FLOW.selected : FLOW.border)};
  border-radius: ${FLOW.radius};
  background: ${(p) => (p.$current ? FLOW.selectedDim : FLOW.bgElevated)};
  animation: ${flowFadeSlideUp} 0.3s ease;

  @container (max-width: 440px) {
    grid-template-columns: auto minmax(0, 1fr);
  }
`;

/** One height for every take; the width follows the shape of its video. */
export const TakePlay = styled.button<{ $ratio: number }>`
  display: grid;
  place-items: center;
  height: 64px;
  aspect-ratio: ${(p) => p.$ratio};
  padding: 0;
  border: none;
  border-radius: ${FLOW.radiusSm};
  overflow: hidden;
  background: ${FLOW.bgInput} center / cover no-repeat;
  color: ${FLOW.textMuted};
  cursor: pointer;

  &:disabled {
    cursor: default;
  }

  &:enabled svg {
    box-sizing: content-box;
    padding: 6px;
    background: rgba(0, 0, 0, 0.7);
    border-radius: 50%;
    color: ${FLOW.text};
  }

  &:hover:enabled svg,
  &:focus-visible svg {
    color: ${FLOW.accent};
  }
`;

export const TakeBody = styled.div`
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-family: ${FLOW.fontFamily};
  font-size: 11px;
  color: ${FLOW.textDim};
  font-variant-numeric: tabular-nums;

  ${ClipName} {
    color: ${FLOW.text};
  }
`;

export const TakeMeta = styled(ClipMeta)`
  align-items: center;
  gap: 4px 8px;
  color: inherit;
`;

export const TakeActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  align-items: center;
  gap: 12px;

  @container (max-width: 440px) {
    grid-column: 1 / -1;
    justify-content: flex-end;
  }

  @media (pointer: coarse) {
    a,
    button {
      min-height: 32px;
    }
  }
`;

export const TakeProgress = styled.div<{ $percent: number }>`
  position: absolute;
  left: 8px;
  right: 8px;
  bottom: 3px;
  height: 2px;
  border-radius: 2px;
  background: ${FLOW.processingDim};

  &::after {
    content: "";
    position: absolute;
    inset: 0 auto 0 0;
    width: ${(p) => p.$percent}%;
    border-radius: 2px;
    background: ${FLOW.processing};
    transition: width 0.4s ease;
  }
`;

export const TakeRemove = styled.button`
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 1px solid ${FLOW.border};
  border-radius: 50%;
  background: transparent;
  color: ${FLOW.textDim};
  cursor: pointer;

  &:hover {
    color: ${FLOW.error};
    border-color: ${FLOW.error};
  }

  @media (pointer: coarse) {
    width: 32px;
    height: 32px;
  }
`;
