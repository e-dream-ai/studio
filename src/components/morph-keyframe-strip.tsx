import { Fragment, useCallback, useState, type ReactNode } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { DreamCardProgress } from "@infinidream/shared/components/dream-progress/dream-progress";
import { AlertTriangle, ArrowRight, Repeat, X } from "lucide-react";
import { selectActiveClip, useMorphStore } from "@/stores/morph.store";
import {
  MORPH_MAX_KEYFRAMES,
  type MorphKeyframe,
} from "@/constants/morph-options";
import { useMorphKeyframeImage } from "../hooks/useMorphKeyframeImage";
import { useStudioEditLock } from "../hooks/useStudioEditLock";
import { MorphKeyframeLightbox } from "./morph-keyframe-lightbox";
import { CARD_THUMB } from "../utils/sized-image";
import {
  FailedOverlay,
  GenerationPlaceholder,
  UploadOverlay,
  UploadPercent,
  UploadRing,
  UploadRingFill,
  UploadRingTrack,
} from "./reference-frame-card.styled";
import {
  LoopCheckbox,
  LoopToggle,
  SectionHeader,
  SectionLabel,
} from "./reference-frame-strip.styled";
import {
  AddRow,
  Connector,
  KeyframeCard,
  KeyframeCount,
  KeyframeImage,
  KeyframeName,
  KeyframeSection,
  KeyframeRemove,
  LoopMark,
  MorphEmpty,
  Ribbon,
  StripHint,
} from "./morph-app.styled";

const TransitionArrow = () => (
  <Connector aria-hidden="true">
    <ArrowRight size={16} strokeWidth={2.2} />
  </Connector>
);

function UploadProgress({ keyframe }: { keyframe: MorphKeyframe }) {
  const percent = Math.round(keyframe.uploadProgress ?? 0);
  return (
    <UploadOverlay
      role="progressbar"
      aria-label={`Uploading ${keyframe.name}`}
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <UploadRing viewBox="0 0 36 36">
        <UploadRingTrack cx="18" cy="18" r="16" />
        <UploadRingFill cx="18" cy="18" r="16" $percent={percent} />
      </UploadRing>
      <UploadPercent>{percent}%</UploadPercent>
    </UploadOverlay>
  );
}

function SortableKeyframe({
  keyframe,
  index,
  ratio,
  onOpen,
}: {
  keyframe: MorphKeyframe;
  index: number;
  ratio: number;
  onOpen: (id: string) => void;
}) {
  const { locked } = useStudioEditLock();
  const image = useMorphKeyframeImage(keyframe, CARD_THUMB);
  const uploading = keyframe.uploadStatus === "uploading";
  const failed = keyframe.uploadStatus === "failed";
  const generatingUuid =
    uploading && !keyframe.imageUrl ? keyframe.dreamUuid : undefined;
  const busy = uploading || failed;

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: keyframe.id, disabled: busy || locked });

  return (
    <KeyframeCard
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      $ratio={ratio}
      $isDragging={isDragging}
      $uploading={uploading}
      $failed={failed}
      {...(busy ? undefined : { ...attributes, ...listeners })}
    >
      {generatingUuid ? (
        <GenerationPlaceholder title={keyframe.name}>
          <DreamCardProgress
            dream={{ uuid: generatingUuid, status: "queue" }}
          />
        </GenerationPlaceholder>
      ) : image.src ? (
        <KeyframeImage
          src={image.src}
          alt={keyframe.name}
          draggable={false}
          data-edit-lock-allow={busy ? undefined : true}
          $clickable={!busy}
          onClick={busy ? undefined : () => onOpen(keyframe.id)}
          onError={image.onError}
        />
      ) : (
        <KeyframeName>{keyframe.name}</KeyframeName>
      )}

      {uploading && !generatingUuid ? (
        <UploadProgress keyframe={keyframe} />
      ) : null}
      {failed ? (
        <FailedOverlay role="alert">
          <AlertTriangle size={16} strokeWidth={2.2} />
          Upload failed
        </FailedOverlay>
      ) : null}

      {uploading ? null : (
        <KeyframeRemove
          type="button"
          aria-label={`Remove image ${index + 1}`}
          title="Remove this image"
          onPointerDown={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
          onClick={() => useMorphStore.getState().removeKeyframe(keyframe.id)}
        >
          <X size={13} strokeWidth={2.6} />
        </KeyframeRemove>
      )}
    </KeyframeCard>
  );
}

function LoopReturn({ first, ratio }: { first: MorphKeyframe; ratio: number }) {
  const image = useMorphKeyframeImage(first, CARD_THUMB);
  return (
    <KeyframeCard $ratio={ratio} $loop title="The morph ends back on image 1">
      {image.src ? (
        <KeyframeImage src={image.src} alt="" onError={image.onError} />
      ) : null}
      <LoopMark>
        <Repeat size={14} strokeWidth={2.2} aria-hidden="true" />
      </LoopMark>
    </KeyframeCard>
  );
}

const REORDER_HINT =
  "Drag to reorder. Images are cropped to the selected size.";

const stripHint = (count: number) => {
  if (count === 1) return "Add one more image to start.";
  return count >= MORPH_MAX_KEYFRAMES
    ? `Image limit reached. ${REORDER_HINT}`
    : REORDER_HINT;
};

export function MorphKeyframeStrip({
  children,
  onRemix,
}: {
  children: ReactNode;
  onRemix: () => void;
}) {
  const keyframes = useMorphStore((s) => selectActiveClip(s).keyframes);
  const loop = useMorphStore((s) => selectActiveClip(s).settings.loop);
  const ratio = useMorphStore((s) => {
    const { width, height } = selectActiveClip(s).settings;
    return width / height;
  });

  const [openId, setOpenId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const handleDragEnd = useCallback(({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    useMorphStore.getState().moveKeyframe(String(active.id), String(over.id));
  }, []);

  const first = keyframes[0];
  const closesLoop = loop && keyframes.length > 1 && first;

  return (
    <KeyframeSection>
      <SectionHeader>
        <SectionLabel id="morph-images-label">Images</SectionLabel>
        <KeyframeCount>
          {keyframes.length} of {MORPH_MAX_KEYFRAMES}
        </KeyframeCount>
      </SectionHeader>

      {keyframes.length === 0 ? (
        <MorphEmpty>
          Add 2 to {MORPH_MAX_KEYFRAMES} images to morph into one video.
        </MorphEmpty>
      ) : (
        <>
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
            autoScroll={{ threshold: { x: 0.2, y: 0 } }}
          >
            <SortableContext
              items={keyframes.map((keyframe) => keyframe.id)}
              strategy={horizontalListSortingStrategy}
            >
              <Ribbon role="group" aria-labelledby="morph-images-label">
                {keyframes.map((keyframe, index) => (
                  <Fragment key={keyframe.id}>
                    {index > 0 ? <TransitionArrow /> : null}
                    <SortableKeyframe
                      keyframe={keyframe}
                      index={index}
                      ratio={ratio}
                      onOpen={setOpenId}
                    />
                  </Fragment>
                ))}
                {closesLoop ? (
                  <>
                    <TransitionArrow />
                    <LoopReturn first={first} ratio={ratio} />
                  </>
                ) : null}
              </Ribbon>
            </SortableContext>
          </DndContext>
          <StripHint>{stripHint(keyframes.length)}</StripHint>
        </>
      )}

      <AddRow>
        {children}
        {keyframes.length > 1 ? (
          <LoopToggle title="End the video back on the first image, so it repeats without a cut">
            <LoopCheckbox
              type="checkbox"
              checked={loop}
              onChange={(event) =>
                useMorphStore
                  .getState()
                  .setSettings({ loop: event.target.checked })
              }
            />
            Loop
          </LoopToggle>
        ) : null}
      </AddRow>

      {openId ? (
        <MorphKeyframeLightbox
          openId={openId}
          onOpenChange={setOpenId}
          onRemix={onRemix}
        />
      ) : null}
    </KeyframeSection>
  );
}
