import { describe, expect, it } from "vitest";
import {
  DEFAULT_MORPH_SETTINGS,
  type MorphClip,
  type MorphKeyframe,
  type MorphSettings,
  type MorphTake,
} from "@/constants/morph-options";
import {
  clipPlaylistDreams,
  isMorphClipBehind,
  morphClipNames,
  morphClipsToRender,
  morphPlaylistDreams,
} from "@/utils/morph-params";

const images: MorphKeyframe[] = ["a", "b"].map((id) => ({
  id,
  dreamUuid: id,
  imageUrl: "",
  name: id,
  prompt: "",
}));

const settings = (patch?: Partial<MorphSettings>): MorphSettings => ({
  ...DEFAULT_MORPH_SETTINGS,
  ...patch,
});

const take = (
  dreamUuid: string,
  createdAt: number,
  patch?: Partial<MorphTake>,
): MorphTake => ({
  dreamUuid,
  createdAt,
  status: "processed",
  keyframes: images,
  settings: settings(),
  ...patch,
});

const clip = (patch?: Partial<MorphClip>): MorphClip => ({
  id: "clip",
  keyframes: images,
  settings: settings(),
  takes: [],
  ...patch,
});

describe("the take in the playlist", () => {
  const takes = [take("new", 3), take("old", 1)];

  it("is the newest finished one", () => {
    expect(clipPlaylistDreams(clip({ takes }))).toEqual(["new"]);
    expect(
      clipPlaylistDreams(
        clip({ takes: [take("busy", 5, { status: "processing" }), ...takes] }),
      ),
    ).toEqual(["new"]);
  });

  it("is the picked one until a later render finishes", () => {
    const picked = { dreamUuid: "old", at: 4 };
    expect(clipPlaylistDreams(clip({ takes, picked }))).toEqual(["old"]);

    const later = take("later", 5, { status: "queue" });
    expect(
      clipPlaylistDreams(clip({ takes: [later, ...takes], picked })),
    ).toEqual(["old"]);
    expect(
      clipPlaylistDreams(
        clip({ takes: [{ ...later, status: "processed" }, ...takes], picked }),
      ),
    ).toEqual(["later"]);
  });

  it("falls back to the newest when the picked one is removed", () => {
    expect(
      clipPlaylistDreams(clip({ takes, picked: { dreamUuid: "gone", at: 4 } })),
    ).toEqual(["new"]);
  });

  it("joins the takes kept from before, one per clip otherwise", () => {
    expect(
      morphPlaylistDreams([
        clip({
          takes: [take("n", 4), take("k2", 2), take("k1", 1)],
          keptTakes: ["k1", "k2"],
        }),
        clip({ takes }),
        clip(),
      ]),
    ).toEqual(["k1", "k2", "n", "new"]);
  });
});

describe("what Render all starts", () => {
  it("is every ready clip that is new, edited or failed", () => {
    const fresh = clip({ id: "fresh" });
    const done = clip({ id: "done", takes: [take("t", 1)] });
    const running = clip({
      id: "running",
      takes: [take("t", 1, { status: "queue" })],
    });
    const edited = clip({
      id: "edited",
      takes: [take("t", 1)],
      settings: settings({ prompt: "changed" }),
    });
    const failed = clip({
      id: "failed",
      takes: [take("t", 1, { status: "failed" })],
    });
    const oneImage = clip({ id: "one", keyframes: images.slice(0, 1) });
    expect(
      morphClipsToRender([fresh, done, running, edited, failed, oneImage]).map(
        ({ id }) => id,
      ),
    ).toEqual(["fresh", "edited", "failed"]);
    expect(isMorphClipBehind(done)).toBe(false);
  });
});

describe("morphClipNames", () => {
  it("numbers repeats, and uses the position without a prompt", () => {
    const waves = clip({ settings: settings({ prompt: "glowing waves" }) });
    const [first, second, third] = morphClipNames([waves, clip(), waves]);
    expect(second).toBe("Dream 2");
    expect(third).toBe(`${first} 2`);
  });
});
