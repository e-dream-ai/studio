import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import { useShallow } from "zustand/react/shallow";
import {
  everyMorphClip,
  selectActiveClip,
  useMorphStore,
} from "@/stores/morph.store";
import { MorphFrame } from "./morph-app.styled";
import { useFileDropUpload } from "../hooks/useFileDropUpload";
import { useMorphJobProgress } from "../hooks/useMorphJobProgress";
import {
  useGeneratedFrameSync,
  type GeneratedFrameTarget,
} from "../hooks/useGeneratedFrameSync";
import {
  addDreamsAsKeyframes,
  addGeneratedKeyframe,
  useMorphKeyframeUpload,
} from "../hooks/useMorphKeyframeUpload";
import { useMorphLoopKeyframes } from "../hooks/useMorphLoopKeyframes";
import { useMorphPlaylistSync } from "../hooks/useMorphPlaylistSync";
import { useStudioEditLock } from "../hooks/useStudioEditLock";
import { AddReferenceFramesFromPlaylistModal } from "./add-reference-frames-from-playlist-modal";
import { EditLock } from "./edit-lock";
import { GenerateReferenceFramesModal } from "./generate-reference-frames-modal";
import { MorphClipHistory } from "./morph-clip-history";
import { MorphClipList } from "./morph-clip-list";
import { MorphKeyframeStrip } from "./morph-keyframe-strip";
import { MorphSettingsPanel } from "./morph-settings-panel";
import { MorphTakes } from "./morph-takes";
import { AddButton, AddButtonPlus } from "./reference-frame-strip.styled";
import { SelectImageDreamModal } from "./select-image-dream-modal";

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

type PickerKind = "generate" | "playlist" | "library";

/** The clip is the one shown when the dialog opened: images can arrive later. */
interface Picker {
  kind: PickerKind;
  clipId: string;
}

const generatedKeyframes: GeneratedFrameTarget = {
  frames: () =>
    everyMorphClip(useMorphStore.getState()).flatMap((clip) => clip.keyframes),
  update: (id, patch) => useMorphStore.getState().updateKeyframe(id, patch),
  remove: (id) => useMorphStore.getState().removeKeyframe(id),
};

export function MorphApp() {
  const { locked } = useStudioEditLock();
  useMorphJobProgress();
  useMorphPlaylistSync(!locked);
  useMorphLoopKeyframes(!locked);
  useGeneratedFrameSync(generatedKeyframes);
  const uploadFiles = useMorphKeyframeUpload();

  const [picker, setPicker] = useState<Picker | null>(null);
  const openPicker = (kind: PickerKind) =>
    setPicker({ kind, clipId: selectActiveClip(useMorphStore.getState()).id });
  const closePicker = useCallback(() => setPicker(null), []);
  const clipId = useMorphStore((s) => selectActiveClip(s).id);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const keyframeDreamUuids = useMorphStore(
    useShallow((s) =>
      selectActiveClip(s).keyframes.flatMap(({ dreamUuid }) =>
        dreamUuid ? [dreamUuid] : [],
      ),
    ),
  );
  const existingDreamUuids = useMemo(
    () => new Set(keyframeDreamUuids),
    [keyframeDreamUuids],
  );

  const handleFiles = useCallback(
    (files: File[]) => void uploadFiles(files),
    [uploadFiles],
  );
  const handleFileInput = (event: ChangeEvent<HTMLInputElement>) => {
    handleFiles(Array.from(event.target.files ?? []));
    event.target.value = "";
  };

  const { isDragOver, dropHandlers } = useFileDropUpload({
    accept: IMAGE_TYPES,
    onFiles: handleFiles,
    disabled: locked,
  });

  return (
    <MorphFrame $dragOver={isDragOver} {...dropHandlers}>
      <EditLock>
        <MorphClipList />
        <MorphKeyframeStrip key={clipId} onRemix={() => openPicker("generate")}>
          <AddButton
            type="button"
            onClick={() => fileInputRef.current?.click()}
          >
            <AddButtonPlus>+</AddButtonPlus> Upload
          </AddButton>
          <AddButton type="button" onClick={() => openPicker("generate")}>
            <AddButtonPlus>+</AddButtonPlus> Generate
          </AddButton>
          <AddButton type="button" onClick={() => openPicker("playlist")}>
            <AddButtonPlus>+</AddButtonPlus> From Playlist
          </AddButton>
          <AddButton type="button" onClick={() => openPicker("library")}>
            <AddButtonPlus>+</AddButtonPlus> My Images
          </AddButton>
        </MorphKeyframeStrip>
        <MorphSettingsPanel />
      </EditLock>

      <MorphTakes key={clipId} />
      <MorphClipHistory />

      <input
        ref={fileInputRef}
        type="file"
        accept={IMAGE_TYPES.join(",")}
        multiple
        hidden
        onChange={handleFileInput}
      />

      {picker?.kind === "generate" ? (
        <GenerateReferenceFramesModal
          onClose={closePicker}
          onCreated={(dream) => addGeneratedKeyframe(dream, picker.clipId)}
        />
      ) : null}
      {picker?.kind === "playlist" ? (
        <AddReferenceFramesFromPlaylistModal
          onClose={closePicker}
          existingDreamUuids={existingDreamUuids}
          onAdd={(dreams) => addDreamsAsKeyframes(dreams, picker.clipId)}
        />
      ) : null}
      {picker?.kind === "library" ? (
        <SelectImageDreamModal
          onClose={closePicker}
          existingDreamUuids={existingDreamUuids}
          onAdd={(dreams) => addDreamsAsKeyframes(dreams, picker.clipId)}
        />
      ) : null}
    </MorphFrame>
  );
}
