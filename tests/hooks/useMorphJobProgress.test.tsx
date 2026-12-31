// @vitest-environment jsdom
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MorphTakes } from "@/components/morph-takes";
import {
  DEFAULT_MORPH_SETTINGS,
  type MorphTakeStatus,
} from "@/constants/morph-options";
import { useMorphJobProgress } from "@/hooks/useMorphJobProgress";
import { selectMorphProject, useMorphStore } from "@/stores/morph.store";
import { fakeApi, sent, type FakeApi } from "../helpers/fake-api";
import { createFakeSocket, createWrapper } from "../helpers/providers";

const PREVIEW = "GET /v1/dream/t/preview";

function Editor() {
  useMorphJobProgress();
  return <MorphTakes />;
}

const open = (status: MorphTakeStatus = "queue") => {
  useMorphStore.getState().restoreMorph({
    clips: [
      {
        id: "c",
        keyframes: [],
        settings: DEFAULT_MORPH_SETTINGS,
        takes: [
          {
            dreamUuid: "t",
            status,
            createdAt: 1,
            keyframes: [],
            settings: DEFAULT_MORPH_SETTINGS,
          },
        ],
      },
    ],
  });
  const socket = createFakeSocket();
  const view = render(<Editor />, createWrapper({ socket }));
  const report = (status: string, stage: string, progress: number | null) =>
    act(() =>
      socket.receive("job:progress", {
        dream_uuid: "t",
        status,
        stage,
        progress,
      }),
    );
  const thumbnail = () =>
    view.container.querySelector<HTMLElement>("li > button")!;
  return { ...view, report, thumbnail };
};

let api: FakeApi;

beforeEach(() => {
  useMorphStore.getState().resetMorph();
  api = fakeApi();
  api.mockImplementation(({ url }) =>
    url.endsWith("/preview")
      ? { data: { preview_frame: "FRAME" } }
      : { data: {} },
  );
});

afterEach(cleanup);

describe("a take while it renders", () => {
  it("goes from queued to rendering to ingesting", () => {
    const { report, getByText } = open();
    getByText("Queued");
    report("IN_PROGRESS", "rendering", null);
    getByText("Rendering");
    report("IN_PROGRESS", "rendering", 41.7);
    getByText("Rendering 41%");
    report("IN_PROGRESS", "rendering", 99.9);
    getByText("Rendering 99%");
    report("IN_QUEUE", "ingesting", null);
    getByText("Ingesting");
    report("COMPLETED", "completed", 100);
    getByText("Done");
  });

  it("shows the latest frame once there is a percentage, and keeps it", async () => {
    const { report, thumbnail } = open();
    report("IN_PROGRESS", "rendering", null);
    expect(sent(api)).not.toContain(PREVIEW);

    report("IN_PROGRESS", "rendering", 2);
    await waitFor(() =>
      expect(thumbnail().style.backgroundImage).toContain("FRAME"),
    );
    expect(thumbnail().querySelector("svg")).toBeNull();

    report("IN_PROGRESS", "ingesting", null);
    expect(thumbnail().style.backgroundImage).toContain("FRAME");

    report("FAILED", "failed", null);
    expect(thumbnail().style.backgroundImage).toBe("");
    expect(thumbnail().querySelector("svg")).not.toBeNull();
  });

  it("does not save the stage with the project", () => {
    const { report } = open("processing");
    report("IN_PROGRESS", "ingesting", 50);
    const [take] = useMorphStore.getState().clips[0]!.takes;
    expect(take).toMatchObject({ ingesting: true, progress: 50 });
    const saved = selectMorphProject(useMorphStore.getState());
    expect(JSON.stringify(saved)).not.toMatch(/ingesting|progress/);
  });
});
