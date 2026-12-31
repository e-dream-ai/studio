import { create } from "zustand";
import { v4 as uuidv4 } from "uuid";
import {
  DEFAULT_MORPH_SETTINGS,
  MORPH_MAX_KEYFRAMES,
  MORPH_TAKE_LIMIT,
  type MorphClip,
  type MorphKeyframe,
  type MorphSettings,
  type MorphTake,
  type MorphTakeStatus,
  MORPH_PLAYS,
  type RemovedMorphClip,
} from "@/constants/morph-options";
import { capHistory } from "@/utils/clip-history";
import { DEFAULT_MORPH_PROMPT } from "@/utils/morph-presets";

type MorphStoreState = {
  clips: MorphClip[];
  /** Clips taken out of the list, newest first. */
  removedClips: RemovedMorphClip[];
  /** The clip the editor shows. */
  activeId: string | null;
  /** Plays per dream for a playlist not made yet; after that it holds them. */
  newPlaylistPlays: number;
  savedPlaylistUuid: string | null;
  syncedPlaylistDreamUuids: string[];

  /** Add an empty clip with the active clip's settings, and open it. */
  addClip: () => void;
  duplicateClip: (id: string) => void;
  /** Move a clip to History. */
  removeClip: (id: string) => void;
  /** Put a clip from History back where it was, and open it. */
  restoreClip: (id: string) => void;
  moveClip: (id: string, delta: number) => void;
  selectClip: (id: string) => void;

  /** Add images to a clip, or to the active one. Makes the first clip. */
  addKeyframes: (
    keyframes: readonly MorphKeyframe[],
    clipId?: string | null,
  ) => void;
  updateKeyframe: (
    id: string,
    patch: Partial<Omit<MorphKeyframe, "id">>,
  ) => void;
  removeKeyframe: (id: string) => void;
  moveKeyframe: (id: string, toId: string) => void;
  /** Change the active clip's settings. Makes the first clip. */
  setSettings: (patch: Partial<MorphSettings>) => void;

  recordTake: (clipId: string, take: MorphTake) => void;
  updateTakeStatus: (
    dreamUuid: string,
    status: MorphTakeStatus,
    progress?: number,
    ingesting?: boolean,
  ) => void;
  markTakeLoop: (dreamUuid: string) => void;
  removeTake: (dreamUuid: string) => void;
  /** Load a take's images and settings back into its clip. */
  restoreTake: (dreamUuid: string) => void;
  /** Choose the take that goes in the playlist. */
  pickTake: (dreamUuid: string) => void;

  setNewPlaylistPlays: (plays: number) => void;
  linkSavedPlaylist: (uuid: string, syncedDreamUuids: string[]) => void;
  setPlaylistDreamsSynced: (dreamUuids: string[]) => void;

  restoreMorph: (
    state: Partial<MorphProjectState> & LegacyMorphProject,
  ) => void;
  resetMorph: () => void;
};

export type MorphProjectState = Pick<
  MorphStoreState,
  | "clips"
  | "removedClips"
  | "newPlaylistPlays"
  | "savedPlaylistUuid"
  | "syncedPlaylistDreamUuids"
>;

/** A project saved when it held a single video. */
export interface LegacyMorphProject {
  keyframes?: MorphKeyframe[];
  settings?: Partial<MorphSettings>;
  takes?: MorphTake[];
}

const DEFAULTS = {
  clips: [] as MorphClip[],
  removedClips: [] as RemovedMorphClip[],
  activeId: null as string | null,
  newPlaylistPlays: MORPH_PLAYS.initial as number,
  savedPlaylistUuid: null as string | null,
  syncedPlaylistDreamUuids: [] as string[],
};

const FIRST_CLIP_SETTINGS: MorphSettings = {
  ...DEFAULT_MORPH_SETTINGS,
  prompt: DEFAULT_MORPH_PROMPT,
};

/** What the editor shows before the project has a clip. */
const EMPTY_CLIP: MorphClip = {
  id: "",
  keyframes: [],
  settings: FIRST_CLIP_SETTINGS,
  takes: [],
};

export const selectActiveClip = ({
  clips,
  activeId,
}: Pick<MorphStoreState, "clips" | "activeId">): MorphClip =>
  clips.find((clip) => clip.id === activeId) ?? clips[0] ?? EMPTY_CLIP;

/** Every clip, removed ones too: their uploads and renders keep going. */
export const everyMorphClip = ({
  clips,
  removedClips,
}: Pick<MorphStoreState, "clips" | "removedClips">): MorphClip[] => [
  ...clips,
  ...removedClips.map(({ clip }) => clip),
];

export const hasMorphContent = ({ keyframes, takes }: MorphClip): boolean =>
  keyframes.length > 0 || takes.length > 0;

const newClip = (settings: MorphSettings = FIRST_CLIP_SETTINGS) => ({
  id: uuidv4(),
  keyframes: [],
  settings: { ...settings },
  takes: [],
});

const completeSettings = (
  settings?: Partial<MorphSettings>,
): MorphSettings => ({
  ...DEFAULT_MORPH_SETTINGS,
  ...settings,
});

const completeClip = (clip: MorphClip): MorphClip => ({
  ...clip,
  keyframes: clip.keyframes ?? [],
  settings: completeSettings(clip.settings),
  takes: (clip.takes ?? []).map((take) => ({
    ...take,
    settings: completeSettings(take.settings),
  })),
});

const clipFromLegacy = (
  { keyframes = [], settings, takes = [] }: LegacyMorphProject,
  synced: readonly string[],
): MorphClip[] => {
  if (!settings && keyframes.length === 0 && takes.length === 0) return [];
  const inPlaylist = new Set(synced);
  const keptTakes = takes.flatMap(({ dreamUuid }) =>
    inPlaylist.has(dreamUuid) ? [dreamUuid] : [],
  );
  return [
    completeClip({
      id: uuidv4(),
      keyframes,
      settings: completeSettings(settings),
      takes,
      ...(keptTakes.length > 0 && { keptTakes }),
    }),
  ];
};

const isSaveable = ({ dreamUuid, uploadStatus }: MorphKeyframe) =>
  Boolean(dreamUuid) && uploadStatus !== "failed";

const savedClip = (clip: MorphClip): MorphClip => ({
  ...clip,
  keyframes: clip.keyframes.filter(isSaveable),
  takes: clip.takes.map((take) => ({
    ...take,
    progress: undefined,
    ingesting: undefined,
    // Looked up again by dream when a take is reused. Saved, the signed links
    // of every take would fill most of a project's size limit.
    keyframes: take.keyframes.map((keyframe) =>
      keyframe.dreamUuid ? { ...keyframe, imageUrl: "" } : keyframe,
    ),
  })),
});

export const selectMorphProject = (
  state: MorphStoreState,
): MorphProjectState => ({
  clips: state.clips.map(savedClip),
  removedClips: state.removedClips.map((removed) => ({
    ...removed,
    clip: savedClip(removed.clip),
  })),
  newPlaylistPlays: state.newPlaylistPlays,
  savedPlaylistUuid: state.savedPlaylistUuid,
  syncedPlaylistDreamUuids: state.syncedPlaylistDreamUuids,
});

type Clips = Pick<MorphStoreState, "clips" | "removedClips">;

/** Update the clips `matches` picks, in the list or in History. */
const mapClips = (
  { clips, removedClips }: Clips,
  matches: (clip: MorphClip) => boolean,
  update: (clip: MorphClip) => MorphClip,
): Clips => ({
  clips: clips.some(matches)
    ? clips.map((clip) => (matches(clip) ? update(clip) : clip))
    : clips,
  removedClips: removedClips.some(({ clip }) => matches(clip))
    ? removedClips.map((removed) =>
        matches(removed.clip)
          ? { ...removed, clip: update(removed.clip) }
          : removed,
      )
    : removedClips,
});

const hasKeyframe = (id: string) => (clip: MorphClip) =>
  clip.keyframes.some((keyframe) => keyframe.id === id);

const hasTake = (dreamUuid: string) => (clip: MorphClip) =>
  clip.takes.some((take) => take.dreamUuid === dreamUuid);

/** The state with a clip to edit: a project's first edit makes one. */
const withActiveClip = (s: MorphStoreState) => {
  const active = selectActiveClip(s);
  if (active !== EMPTY_CLIP) return { state: s, id: active.id };
  const clip = newClip();
  return {
    state: { ...s, clips: [clip], activeId: clip.id },
    id: clip.id,
  };
};

export const useMorphStore = create<MorphStoreState>()((set) => ({
  ...DEFAULTS,

  addClip: () =>
    set((s) => {
      const clip = newClip(selectActiveClip(s).settings);
      return { clips: [...s.clips, clip], activeId: clip.id };
    }),

  duplicateClip: (id) =>
    set((s) => {
      const index = s.clips.findIndex((clip) => clip.id === id);
      const source = s.clips[index];
      if (!source) return s;
      const copy: MorphClip = {
        ...newClip(source.settings),
        // An upload still on its way only reports to the image it started as.
        keyframes: source.keyframes
          .filter(isSaveable)
          .map((keyframe) => ({ ...keyframe, id: uuidv4() })),
      };
      const clips = [...s.clips];
      clips.splice(index + 1, 0, copy);
      return { clips, activeId: copy.id };
    }),

  removeClip: (id) =>
    set((s) => {
      const index = s.clips.findIndex((clip) => clip.id === id);
      const clip = s.clips[index];
      if (!clip) return s;
      const clips = s.clips.filter((c) => c !== clip);
      return {
        clips,
        removedClips: hasMorphContent(clip)
          ? capHistory([
              { clip, index, removedAt: Date.now() },
              ...s.removedClips,
            ])
          : s.removedClips,
        activeId:
          selectActiveClip(s) === clip
            ? ((clips[index] ?? clips[index - 1])?.id ?? null)
            : s.activeId,
      };
    }),

  restoreClip: (id) =>
    set((s) => {
      const entry = s.removedClips.find(({ clip }) => clip.id === id);
      if (!entry) return s;
      const clips = [...s.clips];
      clips.splice(Math.min(entry.index, clips.length), 0, entry.clip);
      return {
        clips,
        removedClips: s.removedClips.filter((removed) => removed !== entry),
        activeId: id,
      };
    }),

  moveClip: (id, delta) =>
    set((s) => {
      const from = s.clips.findIndex((clip) => clip.id === id);
      const to = from + delta;
      const clip = s.clips[from];
      if (!clip || to < 0 || to >= s.clips.length) return s;
      const clips = s.clips.filter((c) => c !== clip);
      clips.splice(to, 0, clip);
      return { clips };
    }),

  selectClip: (id) =>
    set((s) => (s.clips.some((clip) => clip.id === id) ? { activeId: id } : s)),

  addKeyframes: (keyframes, clipId) =>
    set((s) => {
      if (keyframes.length === 0) return s;
      const { state, id } = clipId
        ? { state: s, id: clipId }
        : withActiveClip(s);
      return {
        activeId: state.activeId,
        ...mapClips(
          state,
          (clip) => clip.id === id,
          (clip) => ({
            ...clip,
            keyframes: [...clip.keyframes, ...keyframes].slice(
              0,
              MORPH_MAX_KEYFRAMES,
            ),
          }),
        ),
      };
    }),

  updateKeyframe: (id, patch) =>
    set((s) =>
      mapClips(s, hasKeyframe(id), (clip) => ({
        ...clip,
        keyframes: clip.keyframes.map((keyframe) =>
          keyframe.id === id ? { ...keyframe, ...patch } : keyframe,
        ),
      })),
    ),

  removeKeyframe: (id) =>
    set((s) =>
      mapClips(s, hasKeyframe(id), (clip) => ({
        ...clip,
        keyframes: clip.keyframes.filter((keyframe) => keyframe.id !== id),
      })),
    ),

  moveKeyframe: (id, toId) =>
    set((s) =>
      mapClips(s, hasKeyframe(id), (clip) => {
        const moved = clip.keyframes.find((keyframe) => keyframe.id === id);
        const to = clip.keyframes.findIndex((keyframe) => keyframe.id === toId);
        if (!moved || to === -1) return clip;
        const keyframes = clip.keyframes.filter(
          (keyframe) => keyframe !== moved,
        );
        keyframes.splice(to, 0, moved);
        return { ...clip, keyframes };
      }),
    ),

  setSettings: (patch) =>
    set((s) => {
      const { state, id } = withActiveClip(s);
      return {
        activeId: state.activeId,
        ...mapClips(
          state,
          (clip) => clip.id === id,
          (clip) => ({ ...clip, settings: { ...clip.settings, ...patch } }),
        ),
      };
    }),

  // The clip may have been removed while its render was being submitted.
  recordTake: (clipId, take) =>
    set((s) =>
      mapClips(
        s,
        (clip) => clip.id === clipId,
        (clip) => ({
          ...clip,
          takes: [take, ...clip.takes].slice(0, MORPH_TAKE_LIMIT),
        }),
      ),
    ),

  updateTakeStatus: (dreamUuid, status, progress, ingesting = false) =>
    set((s) =>
      mapClips(
        s,
        (clip) =>
          clip.takes.some(
            (take) =>
              take.dreamUuid === dreamUuid &&
              (take.status !== status ||
                take.progress !== progress ||
                Boolean(take.ingesting) !== ingesting),
          ),
        (clip) => ({
          ...clip,
          takes: clip.takes.map((take) =>
            take.dreamUuid === dreamUuid
              ? { ...take, status, progress, ingesting }
              : take,
          ),
        }),
      ),
    ),

  markTakeLoop: (dreamUuid) =>
    set((s) =>
      mapClips(s, hasTake(dreamUuid), (clip) => ({
        ...clip,
        takes: clip.takes.map((take) =>
          take.dreamUuid === dreamUuid ? { ...take, loopMarked: true } : take,
        ),
      })),
    ),

  removeTake: (dreamUuid) =>
    set((s) =>
      mapClips(s, hasTake(dreamUuid), (clip) => ({
        ...clip,
        takes: clip.takes.filter((take) => take.dreamUuid !== dreamUuid),
      })),
    ),

  restoreTake: (dreamUuid) =>
    set((s) =>
      mapClips(s, hasTake(dreamUuid), (clip) => {
        const take = clip.takes.find((t) => t.dreamUuid === dreamUuid);
        if (!take) return clip;
        return {
          ...clip,
          // New ids, so late updates to the replaced images miss these.
          keyframes: take.keyframes.map((keyframe) => ({
            ...keyframe,
            id: uuidv4(),
          })),
          settings: completeSettings(take.settings),
        };
      }),
    ),

  pickTake: (dreamUuid) =>
    set((s) =>
      mapClips(s, hasTake(dreamUuid), (clip) => ({
        ...clip,
        picked: { dreamUuid, at: Date.now() },
      })),
    ),

  setNewPlaylistPlays: (newPlaylistPlays) => set({ newPlaylistPlays }),

  linkSavedPlaylist: (uuid, syncedDreamUuids) =>
    set({
      savedPlaylistUuid: uuid,
      syncedPlaylistDreamUuids: Array.from(new Set(syncedDreamUuids)),
    }),

  setPlaylistDreamsSynced: (dreamUuids) =>
    set({ syncedPlaylistDreamUuids: Array.from(new Set(dreamUuids)) }),

  restoreMorph: ({ keyframes, settings, takes, ...state }) =>
    set((s) => {
      const synced = state.syncedPlaylistDreamUuids ?? [];
      const clips = state.clips
        ? state.clips.map(completeClip)
        : clipFromLegacy({ keyframes, settings, takes }, synced);
      return {
        clips,
        removedClips: (state.removedClips ?? []).map((removed) => ({
          ...removed,
          clip: completeClip(removed.clip),
        })),
        activeId: selectActiveClip({ clips, activeId: s.activeId }).id || null,
        newPlaylistPlays: state.newPlaylistPlays ?? MORPH_PLAYS.initial,
        savedPlaylistUuid: state.savedPlaylistUuid ?? null,
        syncedPlaylistDreamUuids: synced,
      };
    }),

  resetMorph: () => set({ ...DEFAULTS }),
}));
