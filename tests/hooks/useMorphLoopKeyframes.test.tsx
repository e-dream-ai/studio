// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useMorphLoopKeyframes } from "@/hooks/useMorphLoopKeyframes";
import { selectMorphProject, useMorphStore } from "@/stores/morph.store";
import {
  DEFAULT_MORPH_SETTINGS,
  type MorphTake,
} from "@/constants/morph-options";
import {
  bodiesOf,
  failWith,
  fakeApi,
  sent,
  type FakeApi,
} from "../helpers/fake-api";

const bugsnag = vi.hoisted(() => ({ notify: vi.fn() }));
vi.mock("@bugsnag/js", () => ({ default: bugsnag }));

const take = (dreamUuid: string, extra?: Partial<MorphTake>): MorphTake => ({
  dreamUuid,
  status: "processed",
  createdAt: 1,
  keyframes: [],
  settings: DEFAULT_MORPH_SETTINGS,
  ...extra,
});

const open = (...takes: MorphTake[]) =>
  useMorphStore.getState().restoreMorph({
    clips: [
      { id: "c", keyframes: [], settings: DEFAULT_MORPH_SETTINGS, takes },
    ],
  });

const settle = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));

let api: FakeApi;
let dreams: Record<string, object>;
let failUpdates: number;

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  useMorphStore.getState().resetMorph();
  dreams = { a: { name: "A" }, b: { name: "B" } };
  failUpdates = 0;
  let created = 0;
  api = fakeApi();
  api.mockImplementation(({ method, url, data }) => {
    if (method === "POST" && url === "/v1/keyframe")
      return { data: { keyframe: { uuid: `kf-${++created}` } } };
    const uuid = url.replace("/v1/dream/", "");
    const dream = dreams[uuid];
    if (!dream) return failWith(404);
    if (method === "PUT") {
      if (failUpdates-- > 0) return failWith(500);
      dreams[uuid] = { ...dream, ...(data as object) };
    }
    return { data: { dream: { uuid, ...dreams[uuid] } } };
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("useMorphLoopKeyframes", () => {
  it("gives each looping take one keyframe of its own, once", async () => {
    open(take("a"), take("b", { status: "queue" }));
    renderHook(() => useMorphLoopKeyframes(true));
    await settle();

    expect(dreams.a).toMatchObject({
      startKeyframe: "kf-1",
      endKeyframe: "kf-1",
    });
    expect(dreams.b).toMatchObject({
      startKeyframe: "kf-2",
      endKeyframe: "kf-2",
    });

    cleanup();
    api.mockClear();
    const saved = selectMorphProject(useMorphStore.getState());
    useMorphStore.getState().restoreMorph(saved);
    renderHook(() => useMorphLoopKeyframes(true));
    await settle();
    expect(api).not.toHaveBeenCalled();
  });

  it("marks a render started while the editor is open", async () => {
    open(take("a", { loopMarked: true }));
    renderHook(() => useMorphLoopKeyframes(true));
    await settle();
    expect(api).not.toHaveBeenCalled();

    act(() => useMorphStore.getState().recordTake("c", take("b")));
    await settle();
    expect(bodiesOf(api, "PUT", "/v1/dream/b")).toHaveLength(1);
  });

  it("leaves alone takes that don't loop or failed, and a locked project", async () => {
    open(
      take("a", { settings: { ...DEFAULT_MORPH_SETTINGS, loop: false } }),
      take("b", { status: "failed" }),
    );
    renderHook(() => useMorphLoopKeyframes(true));
    await settle();
    cleanup();

    open(take("a"));
    renderHook(() => useMorphLoopKeyframes(false));
    await settle();
    expect(api).not.toHaveBeenCalled();
  });

  it("keeps keyframes a dream already has", async () => {
    dreams.a = { name: "A", startKeyframe: { uuid: "mine" } };
    open(take("a"));
    renderHook(() => useMorphLoopKeyframes(true));
    await settle();
    expect(sent(api)).toEqual(["GET /v1/dream/a"]);
  });

  it("tries again with the same keyframe, and skips a deleted dream", async () => {
    failUpdates = 1;
    open(take("gone"), take("a"));
    renderHook(() => useMorphLoopKeyframes(true));
    await settle(6000);

    expect(bodiesOf(api, "POST", "/v1/keyframe")).toEqual([
      { name: "kf_A loop" },
    ]);
    expect(dreams.a).toMatchObject({ startKeyframe: "kf-1" });
    expect(sent(api).filter((r) => r.endsWith("/gone"))).toHaveLength(1);
    expect(bugsnag.notify).not.toHaveBeenCalled();
  });
});
