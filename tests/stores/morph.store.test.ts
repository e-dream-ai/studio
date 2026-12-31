import { beforeEach, describe, expect, it } from "vitest";
import {
  selectActiveClip,
  selectMorphProject,
  useMorphStore,
} from "@/stores/morph.store";
import {
  DEFAULT_MORPH_SETTINGS,
  type MorphKeyframe,
  type MorphTake,
} from "@/constants/morph-options";
import { morphPlaylistDreams } from "@/utils/morph-params";
import { DEFAULT_MORPH_PROMPT } from "@/utils/morph-presets";

const store = () => useMorphStore.getState();
const active = () => selectActiveClip(store());

const image = (id: string, extra?: Partial<MorphKeyframe>): MorphKeyframe => ({
  id,
  dreamUuid: `dream-${id}`,
  imageUrl: `https://media/${id}.png?sig=1`,
  name: id,
  prompt: "",
  ...extra,
});

const take = (dreamUuid: string, createdAt: number): MorphTake => ({
  dreamUuid,
  status: "processed",
  createdAt,
  keyframes: [image("a"), image("b")],
  settings: DEFAULT_MORPH_SETTINGS,
});

beforeEach(() => store().resetMorph());

describe("clips", () => {
  it("makes the first clip on the first edit", () => {
    expect(store().clips).toHaveLength(0);
    store().setSettings({ prompt: "slow waves" });
    store().addKeyframes([image("a")]);
    expect(store().clips).toHaveLength(1);
    expect(active()).toMatchObject({
      settings: { prompt: "slow waves" },
      keyframes: [{ id: "a" }],
    });
  });

  it("starts the first clip from the default prompt, and keeps a cleared one", () => {
    store().addKeyframes([image("a")]);
    expect(active().settings.prompt).toBe(DEFAULT_MORPH_PROMPT);
    expect(DEFAULT_MORPH_PROMPT).not.toBe("");

    store().setSettings({ prompt: "" });
    const saved = selectMorphProject(store());
    store().restoreMorph(saved);
    store().addClip();
    expect(store().clips.map((clip) => clip.settings.prompt)).toEqual(["", ""]);
  });

  it("adds a clip with the active one's settings and no images", () => {
    store().addKeyframes([image("a")]);
    store().setSettings({ width: 768, height: 768 });
    const first = active().id;
    store().addClip();
    expect(active()).toMatchObject({
      keyframes: [],
      takes: [],
      settings: { width: 768 },
    });

    store().setSettings({ width: 1024 });
    store().selectClip(first);
    expect(active().settings.width).toBe(768);
  });

  it("duplicates images under new ids, without takes or running uploads", () => {
    store().addKeyframes([
      image("a"),
      image("b", { dreamUuid: undefined, uploadStatus: "uploading" }),
    ]);
    store().recordTake(active().id, take("t", 1));
    store().duplicateClip(active().id);

    expect(store().clips).toHaveLength(2);
    expect(active().takes).toHaveLength(0);
    expect(active().keyframes.map((k) => k.dreamUuid)).toEqual(["dream-a"]);
    expect(active().keyframes[0]?.id).not.toBe("a");
  });

  it("puts a removed clip back where it was", () => {
    for (const id of ["a", "b", "c"]) {
      if (id !== "a") store().addClip();
      store().addKeyframes([image(id)]);
    }
    const order = store().clips.map((clip) => clip.id);
    const middle = order[1] ?? "";
    store().selectClip(middle);
    store().removeClip(middle);
    expect(active().id).toBe(order[2]);
    store().restoreClip(middle);
    expect(store().clips.map((clip) => clip.id)).toEqual(order);
    expect(store().removedClips).toHaveLength(0);
  });

  it("drops a clip with nothing in it instead of keeping it in History", () => {
    store().addClip();
    store().removeClip(active().id);
    expect(store().removedClips).toHaveLength(0);
  });

  it("moves a clip, and the playlist order with it", () => {
    store().addKeyframes([image("a")]);
    store().recordTake(active().id, take("one", 1));
    store().addClip();
    store().recordTake(active().id, take("two", 2));
    store().moveClip(active().id, -1);
    expect(morphPlaylistDreams(store().clips)).toEqual(["two", "one"]);
  });
});

describe("late updates", () => {
  it("adds images to the clip they were chosen for", () => {
    store().addKeyframes([image("a")]);
    const first = active().id;
    store().addClip();
    store().addKeyframes([image("b")], first);
    expect(active().keyframes).toHaveLength(0);
    expect(store().clips[0]?.keyframes.map((k) => k.id)).toEqual(["a", "b"]);
  });

  it("reaches a clip in History", () => {
    store().addKeyframes([image("a", { uploadStatus: "uploading" })]);
    const { id } = active();
    store().recordTake(id, { ...take("t", 1), status: "queue" });
    store().removeClip(id);
    store().updateKeyframe("a", { uploadStatus: undefined });
    store().updateTakeStatus("t", "processed");
    expect(store().removedClips[0]?.clip).toMatchObject({
      keyframes: [{ uploadStatus: undefined }],
      takes: [{ status: "processed" }],
    });
  });
});

describe("saving", () => {
  it("opens a project saved with a single video, keeping its playlist", () => {
    const takes = [take("new", 3), take("mid", 2), take("old", 1)];
    store().restoreMorph({
      keyframes: [image("a"), image("b")],
      settings: { prompt: "hello" },
      takes,
      savedPlaylistUuid: "playlist",
      syncedPlaylistDreamUuids: ["old", "mid", "new"],
    });
    expect(store().clips).toHaveLength(1);
    expect(active().settings).toEqual({
      ...DEFAULT_MORPH_SETTINGS,
      prompt: "hello",
    });
    expect(morphPlaylistDreams(store().clips)).toEqual(["old", "mid", "new"]);
  });

  it("round-trips, without the links of the takes' images", () => {
    store().addKeyframes([image("a"), image("b")]);
    store().recordTake(active().id, take("t", 1));
    store().addClip();
    const saved = JSON.parse(JSON.stringify(selectMorphProject(store())));
    expect(JSON.stringify(saved.clips[0].takes)).not.toContain("sig=");
    expect(saved.clips[0].keyframes[0].imageUrl).toContain("sig=");

    store().resetMorph();
    store().restoreMorph(saved);
    expect(selectMorphProject(store())).toEqual(saved);
  });

  it("loads a take's images and settings back into its own clip", () => {
    store().addKeyframes([image("x")]);
    const first = active().id;
    store().recordTake(first, take("t", 1));
    store().addClip();
    store().restoreTake("t");
    expect(active().keyframes).toHaveLength(0);
    expect(store().clips[0]?.keyframes.map((k) => k.dreamUuid)).toEqual([
      "dream-a",
      "dream-b",
    ]);
  });
});
