import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import { useShallow } from "zustand/react/shallow";
import { useMorphStore } from "@/stores/morph.store";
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
import { useMorphPlaylistSync } from "../hooks/useMorphPlaylistSync";
import { useStudioEditLock } from "../hooks/useStudioEditLock";
import { AddReferenceFramesFromPlaylistModal } from "./add-reference-frames-from-playlist-modal";
import { EditLock } from "./edit-lock";
import { GenerateReferenceFramesModal } from "./generate-reference-frames-modal";
import { MorphKeyframeStrip } from "./morph-keyframe-strip";
import { MorphSettingsPanel } from "./morph-settings-panel";
import { MorphTakes } from "./morph-takes";
import { AddButton, AddButtonPlus } from "./reference-frame-strip.styled";
import { SelectImageDreamModal } from "./select-image-dream-modal";

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

type Picker = "generate" | "playlist" | "library";

const generatedKeyframes: GeneratedFrameTarget = {
  frames: () => useMorphStore.getState().keyframes,
  update: (id, patch) => useMorphStore.getState().updateKeyframe(id, patch),
  remove: (id) => useMorphStore.getState().removeKeyframe(id),
};

export function MorphApp() {
  const { locked } = useStudioEditLock();
  useMorphJobProgress();
  useMorphPlaylistSync(!locked);
  useGeneratedFrameSync(generatedKeyframes);
  const uploadFiles = useMorphKeyframeUpload();

  const [picker, setPicker] = useState<Picker | null>(null);
  const closePicker = useCallback(() => setPicker(null), []);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const keyframeDreamUuids = useMorphStore(
    useShallow((s) =>
      s.keyframes.flatMap(({ dreamUuid }) => (dreamUuid ? [dreamUuid] : [])),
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
        <MorphKeyframeStrip onRemix={() => setPicker("generate")}>
          <AddButton
            type="button"
            onClick={() => fileInputRef.current?.click()}
          >
            <AddButtonPlus>+</AddButtonPlus> Upload
          </AddButton>
          <AddButton type="button" onClick={() => setPicker("generate")}>
            <AddButtonPlus>+</AddButtonPlus> Generate
          </AddButton>
          <AddButton type="button" onClick={() => setPicker("playlist")}>
            <AddButtonPlus>+</AddButtonPlus> From Playlist
          </AddButton>
          <AddButton type="button" onClick={() => setPicker("library")}>
            <AddButtonPlus>+</AddButtonPlus> My Images
          </AddButton>
        </MorphKeyframeStrip>
        <MorphSettingsPanel />
      </EditLock>

      <MorphTakes />

      <input
        ref={fileInputRef}
        type="file"
        accept={IMAGE_TYPES.join(",")}
        multiple
        hidden
        onChange={handleFileInput}
      />

      {picker === "generate" ? (
        <GenerateReferenceFramesModal
          onClose={closePicker}
          onCreated={addGeneratedKeyframe}
        />
      ) : null}
      {picker === "playlist" ? (
        <AddReferenceFramesFromPlaylistModal
          onClose={closePicker}
          existingDreamUuids={existingDreamUuids}
          onAdd={addDreamsAsKeyframes}
        />
      ) : null}
      {picker === "library" ? (
        <SelectImageDreamModal
          onClose={closePicker}
          existingDreamUuids={existingDreamUuids}
          onAdd={addDreamsAsKeyframes}
        />
      ) : null}
    </MorphFrame>
  );
}
