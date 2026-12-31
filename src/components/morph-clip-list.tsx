import { useMemo } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useDreamPreviewFrame } from "@infinidream/shared/api/dream/query/useDreamPreviewFrame";
import { isPendingStatus } from "@infinidream/shared/utils/job-progress.util";
import { selectActiveClip, useMorphStore } from "@/stores/morph.store";
import type { MorphClip, MorphKeyframe } from "@/constants/morph-options";
import { useDreamSegments } from "../hooks/useDreamSegments";
import { useMorphKeyframeImage } from "../hooks/useMorphKeyframeImage";
import { useScrollEdges } from "../hooks/useScrollEdges";
import {
  chosenMorphTake,
  isMorphClipBehind,
  morphClipNames,
} from "../utils/morph-params";
import { CARD_THUMB } from "../utils/sized-image";
import {
  AddClipCard,
  AddClipFrame,
  ClipCard,
  ClipCardFrame,
  ClipDeleteButton,
  ClipListLabel,
  ClipMeta,
  ClipName,
  ClipStrip,
  ClipStripViewport,
  ClipThumb,
  SmallButton,
  StatusPill,
  StripActions,
  StripArrow,
} from "./deforum-app.styled";
import { DreamsSection } from "./morph-app.styled";

function ClipStatus({ clip }: { clip: MorphClip }) {
  const pending = clip.takes.find((take) => isPendingStatus(take.status));
  if (pending) {
    const { status, progress } = pending;
    return (
      <StatusPill $tone={status}>
        {status === "queue"
          ? "Queued"
          : progress == null
            ? "Rendering"
            : `${Math.round(progress)}%`}
      </StatusPill>
    );
  }
  const newest = clip.takes[0];
  if (!newest) return <StatusPill $tone="none">Not rendered</StatusPill>;
  if (newest.status === "failed") {
    return <StatusPill $tone="failed">Failed</StatusPill>;
  }
  return isMorphClipBehind(clip) ? (
    <StatusPill $tone="stale">Edited</StatusPill>
  ) : (
    <StatusPill $tone="processed">Done</StatusPill>
  );
}

function Thumb({ clip, src }: { clip: MorphClip; src?: string }) {
  const { width, height } = clip.settings;
  return (
    <ClipThumb
      $ratio={`${width} / ${height}`}
      style={
        src ? { backgroundImage: `url(${JSON.stringify(src)})` } : undefined
      }
    >
      {src || clip.keyframes.length > 0 ? null : "No images yet"}
    </ClipThumb>
  );
}

function FirstImageThumb({
  clip,
  keyframe,
}: {
  clip: MorphClip;
  keyframe: MorphKeyframe;
}) {
  const { src } = useMorphKeyframeImage(keyframe, CARD_THUMB);
  return <Thumb clip={clip} src={src} />;
}

/**
 * The card image: the latest frame of a render in progress, else the poster of
 * the take in the playlist, else the first image.
 */
function ClipThumbnail({ clip, poster }: { clip: MorphClip; poster?: string }) {
  const pending = clip.takes.find((take) => isPendingStatus(take.status));
  const liveFrame = useDreamPreviewFrame(pending?.dreamUuid, Boolean(pending));
  const src = (pending && liveFrame?.src) || poster;
  const first = clip.keyframes[0];
  return !src && first ? (
    <FirstImageThumb clip={clip} keyframe={first} />
  ) : (
    <Thumb clip={clip} src={src} />
  );
}

/** The project's dreams, in playlist order. Clicking one opens it below. */
export function MorphClipList() {
  const clips = useMorphStore((s) => s.clips);
  const activeId = useMorphStore((s) => selectActiveClip(s).id);
  const store = useMorphStore.getState;
  const strip = useScrollEdges<HTMLDivElement>();

  const names = useMemo(() => morphClipNames(clips), [clips]);
  const chosen = useMemo(
    () => clips.map((clip) => chosenMorphTake(clip)?.dreamUuid),
    [clips],
  );
  const segments = useDreamSegments(
    useMemo(() => chosen.flatMap((uuid) => (uuid ? [uuid] : [])), [chosen]),
  );
  const posters = useMemo(
    () => new Map(segments.map(({ key, poster }) => [key, poster])),
    [segments],
  );

  if (clips.length === 0) return null;
  const activeIndex = clips.findIndex((clip) => clip.id === activeId);

  return (
    <DreamsSection>
      <ClipListLabel id="morph-dreams-label">Dreams</ClipListLabel>
      <ClipStripViewport $left={strip.edges.left} $right={strip.edges.right}>
        {strip.edges.left ? (
          <StripArrow
            type="button"
            $side="left"
            data-edit-lock-allow
            aria-label="Scroll to earlier dreams"
            onClick={() => strip.page(-1)}
          >
            <ChevronLeft size={18} strokeWidth={2.4} />
          </StripArrow>
        ) : null}
        <ClipStrip
          ref={strip.ref}
          role="list"
          aria-labelledby="morph-dreams-label"
        >
          {clips.map((clip, index) => {
            const uuid = chosen[index];
            return (
              <ClipCardFrame key={clip.id} role="listitem">
                <ClipCard
                  type="button"
                  data-edit-lock-allow
                  aria-pressed={clip.id === activeId}
                  $selected={clip.id === activeId}
                  onClick={() => store().selectClip(clip.id)}
                >
                  <ClipThumbnail
                    clip={clip}
                    poster={uuid ? posters.get(uuid) : undefined}
                  />
                  <ClipName title={names[index]}>{names[index]}</ClipName>
                  <ClipMeta>
                    <span>
                      {clip.keyframes.length}{" "}
                      {clip.keyframes.length === 1 ? "image" : "images"}
                    </span>
                    {clip.takes.length > 1 ? (
                      <span>{clip.takes.length} takes</span>
                    ) : null}
                  </ClipMeta>
                  <ClipMeta>
                    <ClipStatus clip={clip} />
                  </ClipMeta>
                </ClipCard>
                <ClipDeleteButton
                  type="button"
                  aria-label={`Remove dream ${names[index]}`}
                  title="Remove this dream. It moves to History and leaves the playlist."
                  onClick={() => store().removeClip(clip.id)}
                >
                  ✕
                </ClipDeleteButton>
              </ClipCardFrame>
            );
          })}
          <AddClipFrame role="listitem">
            <AddClipCard type="button" onClick={() => store().addClip()}>
              + Dream
            </AddClipCard>
          </AddClipFrame>
        </ClipStrip>
        {strip.edges.right ? (
          <StripArrow
            type="button"
            $side="right"
            data-edit-lock-allow
            aria-label="Scroll to later dreams"
            onClick={() => strip.page(1)}
          >
            <ChevronRight size={18} strokeWidth={2.4} />
          </StripArrow>
        ) : null}
      </ClipStripViewport>
      <StripActions>
        <SmallButton
          type="button"
          disabled={activeIndex <= 0}
          onClick={() => store().moveClip(activeId, -1)}
        >
          ← Move
        </SmallButton>
        <SmallButton
          type="button"
          disabled={activeIndex === clips.length - 1}
          onClick={() => store().moveClip(activeId, 1)}
        >
          Move →
        </SmallButton>
        <SmallButton
          type="button"
          title="Copy this dream's images, prompts and settings into a new one"
          onClick={() => store().duplicateClip(activeId)}
        >
          Duplicate
        </SmallButton>
      </StripActions>
    </DreamsSection>
  );
}
