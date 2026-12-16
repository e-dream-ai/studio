import { create } from "zustand";
import {
  DEFAULT_MORPH_SETTINGS,
  MORPH_MAX_KEYFRAMES,
  MORPH_TAKE_LIMIT,
  type MorphKeyframe,
  type MorphSettings,
  type MorphTake,
  type MorphTakeStatus,
} from "@/constants/morph-options";

type MorphStoreState = {
  keyframes: MorphKeyframe[];
  settings: MorphSettings;
  takes: MorphTake[];
  savedPlaylistUuid: string | null;
  syncedPlaylistDreamUuids: string[];

  addKeyframes: (keyframes: readonly MorphKeyframe[]) => void;
  updateKeyframe: (
    id: string,
    patch: Partial<Omit<MorphKeyframe, "id">>,
  ) => void;
  removeKeyframe: (id: string) => void;
  moveKeyframe: (id: string, toId: string) => void;
  setSettings: (patch: Partial<MorphSettings>) => void;

  recordTake: (take: MorphTake) => void;
  updateTakeStatus: (
    dreamUuid: string,
    status: MorphTakeStatus,
    progress?: number,
  ) => void;
  removeTake: (dreamUuid: string) => void;
  restoreTake: (dreamUuid: string) => void;

  linkSavedPlaylist: (uuid: string, syncedDreamUuids: string[]) => void;
  setPlaylistDreamsSynced: (dreamUuids: string[]) => void;

  restoreMorph: (state: Partial<MorphProjectState>) => void;
  resetMorph: () => void;
};

export type MorphProjectState = Pick<
  MorphStoreState,
  | "keyframes"
  | "settings"
  | "takes"
  | "savedPlaylistUuid"
  | "syncedPlaylistDreamUuids"
>;

const DEFAULTS: MorphProjectState = {
  keyframes: [],
  settings: DEFAULT_MORPH_SETTINGS,
  takes: [],
  savedPlaylistUuid: null,
  syncedPlaylistDreamUuids: [],
};

const completeSettings = (
  settings?: Partial<MorphSettings>,
): MorphSettings => ({
  ...DEFAULT_MORPH_SETTINGS,
  ...settings,
});

const savedKeyframe = (keyframe: MorphKeyframe): MorphKeyframe => ({
  ...keyframe,
  uploadStatus: undefined,
  uploadProgress: undefined,
});

export const selectMorphProject = (
  state: MorphStoreState,
): MorphProjectState => ({
  keyframes: state.keyframes
    .filter((keyframe) => keyframe.dreamUuid)
    .map(savedKeyframe),
  settings: state.settings,
  takes: state.takes.map((take) => ({ ...take, progress: undefined })),
  savedPlaylistUuid: state.savedPlaylistUuid,
  syncedPlaylistDreamUuids: state.syncedPlaylistDreamUuids,
});

export const useMorphStore = create<MorphStoreState>()((set) => ({
  ...DEFAULTS,

  addKeyframes: (keyframes) =>
    set((s) => ({
      keyframes: [...s.keyframes, ...keyframes].slice(0, MORPH_MAX_KEYFRAMES),
    })),

  updateKeyframe: (id, patch) =>
    set((s) => ({
      keyframes: s.keyframes.map((keyframe) =>
        keyframe.id === id ? { ...keyframe, ...patch } : keyframe,
      ),
    })),

  removeKeyframe: (id) =>
    set((s) => ({
      keyframes: s.keyframes.filter((keyframe) => keyframe.id !== id),
    })),

  moveKeyframe: (id, toId) =>
    set((s) => {
      const moved = s.keyframes.find((keyframe) => keyframe.id === id);
      const to = s.keyframes.findIndex((keyframe) => keyframe.id === toId);
      if (!moved || to === -1) return s;
      const keyframes = s.keyframes.filter((keyframe) => keyframe !== moved);
      keyframes.splice(to, 0, moved);
      return { keyframes };
    }),

  setSettings: (patch) =>
    set((s) => ({ settings: { ...s.settings, ...patch } })),

  recordTake: (take) =>
    set((s) => ({ takes: [take, ...s.takes].slice(0, MORPH_TAKE_LIMIT) })),

  updateTakeStatus: (dreamUuid, status, progress) =>
    set((s) => {
      const current = s.takes.find((take) => take.dreamUuid === dreamUuid);
      if (
        !current ||
        (current.status === status && current.progress === progress)
      ) {
        return s;
      }
      return {
        takes: s.takes.map((take) =>
          take === current ? { ...take, status, progress } : take,
        ),
      };
    }),

  removeTake: (dreamUuid) =>
    set((s) => ({
      takes: s.takes.filter((take) => take.dreamUuid !== dreamUuid),
    })),

  restoreTake: (dreamUuid) =>
    set((s) => {
      const take = s.takes.find((t) => t.dreamUuid === dreamUuid);
      if (!take) return s;
      return {
        keyframes: take.keyframes.map((keyframe) => ({ ...keyframe })),
        settings: completeSettings(take.settings),
      };
    }),

  linkSavedPlaylist: (uuid, syncedDreamUuids) =>
    set({
      savedPlaylistUuid: uuid,
      syncedPlaylistDreamUuids: Array.from(new Set(syncedDreamUuids)),
    }),

  setPlaylistDreamsSynced: (dreamUuids) =>
    set({ syncedPlaylistDreamUuids: Array.from(new Set(dreamUuids)) }),

  restoreMorph: (state) =>
    set({
      ...DEFAULTS,
      ...state,
      keyframes: (state.keyframes ?? []).map(savedKeyframe),
      settings: completeSettings(state.settings),
      takes: (state.takes ?? []).map((take) => ({
        ...take,
        settings: completeSettings(take.settings),
      })),
    }),

  resetMorph: () => set({ ...DEFAULTS }),
}));
