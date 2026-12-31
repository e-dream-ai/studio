import { useMemo, useState } from "react";
import { useMorphStore } from "@/stores/morph.store";
import type { MorphClip, RemovedMorphClip } from "@/constants/morph-options";
import type { CrossfadeSegment } from "./crossfade-video";
import { useDreamSegments } from "../hooks/useDreamSegments";
import { useHasBeenVisible } from "../hooks/useHasBeenVisible";
import { useLightboxA11y } from "../hooks/useLightboxA11y";
import { useMorphKeyframeImage } from "../hooks/useMorphKeyframeImage";
import { useStudioEditLock } from "../hooks/useStudioEditLock";
import {
  chosenMorphTake,
  firstMorphPromptOf,
  morphClipNames,
} from "../utils/morph-params";
import { formatRunTime } from "../utils/transition-history.util";
import { HISTORY_THUMB, sizedImageUrl } from "../utils/sized-image";
import { HistorySection } from "./deforum-app.styled";
import { ClipHistoryGrid } from "./generate-tab.styled";
import {
  HistoryClipBody,
  HistoryClipInfo,
  HistoryClipNote,
  HistoryClipPanel,
  HistoryClipVideo,
} from "./history-clip-dialog.styled";
import { SectionTitle } from "./images-tab.styled";
import {
  AddBtn,
  CancelBtn,
  CloseBtn,
  Footer,
  FooterButtons,
  Header,
  Overlay,
  Title,
} from "./select-modal.styled";
import {
  HistoryItem,
  HistoryPlaceholder,
  HistoryThumb,
  HistoryTime,
} from "./transition-history.styled";

function FirstImage({ clip }: { clip: MorphClip }) {
  const first = clip.keyframes[0] ?? clip.takes[0]?.keyframes[0];
  const { src } = useMorphKeyframeImage(
    first ?? { id: "", imageUrl: "", name: "", prompt: "" },
    HISTORY_THUMB,
  );
  return src ? (
    <img src={src} alt="" loading="lazy" />
  ) : (
    <HistoryPlaceholder>not rendered</HistoryPlaceholder>
  );
}

interface HistoryDialogProps {
  removed: RemovedMorphClip;
  name: string;
  segment?: CrossfadeSegment;
  onClose: () => void;
}

/** A removed dream with its settings, and the choice to put it back. */
function HistoryDialog({
  removed,
  name,
  segment,
  onClose,
}: HistoryDialogProps) {
  const overlayRef = useLightboxA11y<HTMLDivElement>(onClose);
  const { locked } = useStudioEditLock();
  const { clip, removedAt } = removed;
  const { keyframes, settings } = clip;
  const rendered = Boolean(chosenMorphTake(clip));

  return (
    <Overlay
      ref={overlayRef}
      tabIndex={-1}
      data-edit-lock-allow
      onClick={onClose}
    >
      <HistoryClipPanel
        role="dialog"
        aria-modal="true"
        aria-label="Dream from history"
        onClick={(event) => event.stopPropagation()}
      >
        <Header>
          <Title>{name}</Title>
          <CloseBtn type="button" onClick={onClose} aria-label="Close">
            &times;
          </CloseBtn>
        </Header>
        <HistoryClipBody>
          <HistoryClipVideo
            $ratio={segment?.ratio ?? `${settings.width} / ${settings.height}`}
          >
            {segment ? (
              <video
                src={segment.url}
                poster={segment.poster}
                controls
                autoPlay
                loop
                muted
                playsInline
              />
            ) : (
              <span>{rendered ? "Loading…" : "No finished render"}</span>
            )}
          </HistoryClipVideo>
          <HistoryClipInfo>
            <dt>Prompt</dt>
            <dd>{firstMorphPromptOf(keyframes, settings) || "None"}</dd>
            <dt>Settings</dt>
            <dd>
              {keyframes.length} images • {settings.width}×{settings.height} •{" "}
              {settings.length} frames per transition
            </dd>
            <dt>Removed</dt>
            <dd>{formatRunTime(removedAt)}</dd>
          </HistoryClipInfo>
          {rendered && !locked ? (
            <HistoryClipNote>
              Putting this back returns it to the playlist.
            </HistoryClipNote>
          ) : null}
        </HistoryClipBody>
        <Footer>
          <span />
          <FooterButtons>
            <CancelBtn type="button" onClick={onClose}>
              Close
            </CancelBtn>
            {locked ? null : (
              <AddBtn
                type="button"
                onClick={() => {
                  onClose();
                  useMorphStore.getState().restoreClip(clip.id);
                }}
              >
                Put back
              </AddBtn>
            )}
          </FooterButtons>
        </Footer>
      </HistoryClipPanel>
    </Overlay>
  );
}

/** Dreams removed from the list, newest first. */
export function MorphClipHistory() {
  const removedClips = useMorphStore((s) => s.removedClips);
  const [openId, setOpenId] = useState<string | null>(null);
  const section = useHasBeenVisible<HTMLDivElement>();

  const names = useMemo(
    () => morphClipNames(removedClips.map(({ clip }) => clip)),
    [removedClips],
  );
  const chosen = useMemo(
    () => removedClips.map(({ clip }) => chosenMorphTake(clip)?.dreamUuid),
    [removedClips],
  );
  const segments = useDreamSegments(
    useMemo(
      () =>
        section.visible ? chosen.flatMap((uuid) => (uuid ? [uuid] : [])) : [],
      [section.visible, chosen],
    ),
  );
  const segmentAt = (index: number) =>
    segments.find((segment) => segment.key === chosen[index]);

  if (removedClips.length === 0) return null;

  const openIndex = removedClips.findIndex(({ clip }) => clip.id === openId);
  const open = removedClips[openIndex];

  return (
    <HistorySection ref={section.ref}>
      <SectionTitle>History</SectionTitle>
      <ClipHistoryGrid>
        {removedClips.map(({ clip, removedAt }, index) => {
          const poster = segmentAt(index)?.poster;
          const time = formatRunTime(removedAt);
          return (
            <HistoryItem
              key={clip.id}
              type="button"
              data-edit-lock-allow
              $current={false}
              title={names[index]}
              aria-label={`${names[index]}, removed ${time}. Activate to view it.`}
              onClick={() => setOpenId(clip.id)}
            >
              <HistoryThumb $current={false}>
                {poster ? (
                  <img
                    src={sizedImageUrl(poster, HISTORY_THUMB)}
                    alt=""
                    loading="lazy"
                  />
                ) : (
                  <FirstImage clip={clip} />
                )}
              </HistoryThumb>
              <HistoryTime $current={false}>{time}</HistoryTime>
            </HistoryItem>
          );
        })}
      </ClipHistoryGrid>
      {open ? (
        <HistoryDialog
          removed={open}
          name={names[openIndex] ?? ""}
          segment={segmentAt(openIndex)}
          onClose={() => setOpenId(null)}
        />
      ) : null}
    </HistorySection>
  );
}
