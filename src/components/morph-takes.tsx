import { useMemo, useState } from "react";
import { AlertTriangle, Clock, Film, Play, X } from "lucide-react";
import { selectActiveClip, useMorphStore } from "@/stores/morph.store";
import type { MorphTake } from "@/constants/morph-options";
import { ROUTES } from "@infinidream/shared/constants/routes.constants";
import { useDreamSegments } from "../hooks/useDreamSegments";
import { useMorphTakeFrame } from "../hooks/useMorphTakeFrame";
import {
  clipPlaylistDreams,
  firstMorphPromptOf,
  morphTakeStatusText,
} from "../utils/morph-params";
import { nameFromMorphPrompt } from "../utils/morph-presets";
import { EditLock } from "./edit-lock";
import { ForceSettingsDialog } from "./force-settings-dialog";
import { SegmentPreview } from "./segment-preview";
import {
  ClipName,
  LiveCaption,
  PreviewEmpty,
  SmallButton,
  StatusPill,
} from "./deforum-app.styled";
import { OpenDreamLink } from "./transition-settings-panel.styled";
import {
  TakeActions,
  TakeBody,
  TakeList,
  TakeMeta,
  TakePlay,
  TakeProgress,
  TakeRemove,
  TakeRow,
  TakesColumn,
  TakesPreview,
  TakesSection,
  TakesTitle,
} from "./morph-app.styled";

const TAKE_TIME = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

const TAKE_ICONS = {
  queue: Clock,
  processing: Film,
  failed: AlertTriangle,
  processed: Play,
};

const takeTitle = (take: MorphTake) =>
  nameFromMorphPrompt(firstMorphPromptOf(take.keyframes, take.settings)) ||
  `${take.keyframes.length} images`;

interface TakeItemProps {
  take: MorphTake;
  poster?: string;
  current: boolean;
  inPlaylist: boolean;
  onPlay: (dreamUuid: string) => void;
  onReuse: (dreamUuid: string) => void;
}

function TakeItem({
  take,
  poster,
  current,
  inPlaylist,
  onPlay,
  onReuse,
}: TakeItemProps) {
  const { dreamUuid, settings } = take;
  const title = takeTitle(take);
  const playable = take.status === "processed";
  const Icon = TAKE_ICONS[take.status];
  const liveFrame = useMorphTakeFrame(take);
  const thumbnail = poster ?? liveFrame;

  return (
    <TakeRow $current={current}>
      <TakePlay
        type="button"
        $ratio={settings.width / settings.height}
        data-edit-lock-allow
        disabled={!playable}
        aria-label={
          playable ? `Play ${title}` : `${title}, ${morphTakeStatusText(take)}`
        }
        style={
          thumbnail
            ? { backgroundImage: `url(${JSON.stringify(thumbnail)})` }
            : undefined
        }
        onClick={() => onPlay(dreamUuid)}
      >
        {playable || !thumbnail ? <Icon size={16} aria-hidden="true" /> : null}
      </TakePlay>
      <TakeBody>
        <ClipName title={title}>{title}</ClipName>
        <TakeMeta>
          <StatusPill $tone={take.status}>
            {morphTakeStatusText(take)}
          </StatusPill>
          {inPlaylist ? (
            <StatusPill $tone="stale">In playlist</StatusPill>
          ) : null}
          <span>
            {take.keyframes.length} images, {settings.width}×{settings.height}
          </span>
        </TakeMeta>
        <span>{TAKE_TIME.format(take.createdAt)}</span>
      </TakeBody>
      <TakeActions>
        {playable && !inPlaylist ? (
          <SmallButton
            type="button"
            title="Put this take in the playlist instead"
            onClick={() => useMorphStore.getState().pickTake(dreamUuid)}
          >
            Use in playlist
          </SmallButton>
        ) : null}
        <OpenDreamLink
          data-edit-lock-allow
          to={`${ROUTES.VIEW_DREAM}/${dreamUuid}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          Open
        </OpenDreamLink>
        <SmallButton
          type="button"
          title="Load this take's images, prompts and settings into the editor"
          onClick={() => onReuse(dreamUuid)}
        >
          Reuse
        </SmallButton>
        <TakeRemove
          type="button"
          aria-label={`Remove take ${title}`}
          title={
            inPlaylist
              ? "Remove this take. It also leaves the playlist."
              : "Remove this take"
          }
          onClick={() => useMorphStore.getState().removeTake(dreamUuid)}
        >
          <X size={13} strokeWidth={2.6} />
        </TakeRemove>
      </TakeActions>
      {take.status === "processing" && take.progress != null ? (
        <TakeProgress $percent={Math.floor(take.progress)} />
      ) : null}
    </TakeRow>
  );
}

export function MorphTakes() {
  const clip = useMorphStore(selectActiveClip);
  const { takes } = clip;
  const inPlaylist = useMemo(() => new Set(clipPlaylistDreams(clip)), [clip]);
  const processedUuids = useMemo(
    () =>
      takes.flatMap((take) =>
        take.status === "processed" ? [take.dreamUuid] : [],
      ),
    [takes],
  );
  const segments = useDreamSegments(processedUuids);
  const posters = useMemo(
    () => new Map(segments.map((segment) => [segment.key, segment.poster])),
    [segments],
  );

  const [pickedUuid, setPickedUuid] = useState<string | null>(null);
  const [replayToken, setReplayToken] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [reuseUuid, setReuseUuid] = useState<string | null>(null);

  if (takes.length === 0) return null;

  const picked = segments.findIndex((segment) => segment.key === pickedUuid);
  const index = picked >= 0 ? picked : 0;
  const currentUuid = segments[index]?.key;
  const currentTake = takes.find((take) => take.dreamUuid === currentUuid);

  const play = (dreamUuid: string) => {
    setPickedUuid(dreamUuid);
    setReplayToken((token) => token + 1);
  };

  const reuse = (dreamUuid: string) => {
    if (clip.keyframes.length === 0) {
      useMorphStore.getState().restoreTake(dreamUuid);
      return;
    }
    setReuseUuid(dreamUuid);
  };

  return (
    <TakesSection aria-label="Takes">
      <TakesPreview>
        {segments.length === 0 ? (
          <PreviewEmpty>Finished takes play here.</PreviewEmpty>
        ) : (
          <SegmentPreview
            segments={segments}
            index={index}
            onIndexChange={(next) => setPickedUuid(segments[next]?.key ?? null)}
            lightboxOpen={lightboxOpen}
            onLightboxOpenChange={setLightboxOpen}
            replayToken={replayToken}
            caption={
              currentTake ? (
                <LiveCaption>{takeTitle(currentTake)}</LiveCaption>
              ) : undefined
            }
          />
        )}
      </TakesPreview>
      <TakesColumn>
        <TakesTitle>Takes</TakesTitle>
        <EditLock>
          <TakeList>
            {takes.map((take) => (
              <TakeItem
                key={take.dreamUuid}
                take={take}
                poster={posters.get(take.dreamUuid)}
                current={take.dreamUuid === currentUuid}
                inPlaylist={inPlaylist.has(take.dreamUuid)}
                onPlay={play}
                onReuse={reuse}
              />
            ))}
          </TakeList>
        </EditLock>
      </TakesColumn>

      {reuseUuid ? (
        <ForceSettingsDialog
          title="Replace what is in the editor?"
          body="The images, prompts and settings of this take replace the current ones."
          confirmLabel="Replace"
          onConfirm={() => {
            useMorphStore.getState().restoreTake(reuseUuid);
            setReuseUuid(null);
          }}
          onCancel={() => setReuseUuid(null)}
        />
      ) : null}
    </TakesSection>
  );
}
