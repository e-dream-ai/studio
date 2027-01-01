// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StyledProvider } from "@infinidream/shared/styles/styled-provider";
import { EnhanceApp } from "@/components/enhance-app";
import { useEnhanceStore } from "@/stores/enhance.store";
import {
  bodiesOf,
  failWith,
  fakeApi,
  sent,
  type FakeApi,
} from "../helpers/fake-api";
import { createWrapper } from "../helpers/providers";

const SOURCE = "source-1";
const OUTPUT = "output-1";

type Settings = { loops?: number; transitionTime?: number | null };

let api: FakeApi;
let source: Settings | null;
let output: Settings;
let hasWork: boolean;

const playlist = (uuid: string, settings: Settings) => ({
  success: true,
  data: { playlist: { uuid, name: uuid, ...settings } },
});

beforeEach(() => {
  vi.clearAllMocks();
  source = { loops: 3, transitionTime: 1.5 };
  output = { loops: 3, transitionTime: 1.5 };
  hasWork = false;
  useEnhanceStore.getState().resetEnhance();
  useEnhanceStore.setState({
    sourcePlaylist: { uuid: SOURCE, name: "Source" },
    nameOverride: "Enhanced",
    upscaleFactor: 2,
    interpolationFactor: 1,
  });

  const counts = {
    created: 0,
    requeued: 0,
    kept: 1,
    reused: 0,
    replaced: 0,
    cancelled: 0,
    removed: 0,
    skipped: 0,
  };
  api = fakeApi();
  api.mockImplementation(({ method, url, data }) => {
    switch (`${method} ${url}`) {
      case `GET /v1/playlist/${SOURCE}`:
        return source ? playlist(SOURCE, source) : failWith(500);
      case `GET /v1/playlist/${OUTPUT}`:
        return playlist(OUTPUT, output);
      case "POST /v1/playlist":
        return playlist(OUTPUT, {});
      case `PUT /v1/playlist/${OUTPUT}`: {
        const { loops, transitionTime } = data as Settings;
        output = { loops, transitionTime };
        return playlist(OUTPUT, output);
      }
      case `POST /v1/playlist/${OUTPUT}/run`:
      case `POST /v1/playlist/${OUTPUT}/run/preview`:
        return { success: true, data: { result: { ...counts, hasWork } } };
      default:
        throw new Error(`unexpected request: ${method} ${url}`);
    }
  });
});

afterEach(cleanup);

const open = (linked: boolean) => {
  const { wrapper: Wrapper } = createWrapper();
  render(
    <Wrapper>
      <StyledProvider>
        <EnhanceApp
          playlist={linked ? { uuid: OUTPUT, name: "Enhanced" } : null}
        />
      </StyledProvider>
    </Wrapper>,
  );
};

const button = (name: string) =>
  screen.findByRole<HTMLButtonElement>("button", { name });

const previewed = () =>
  waitFor(() =>
    expect(sent(api)).toContain(`POST /v1/playlist/${OUTPUT}/run/preview`),
  );

describe("EnhanceApp playback settings", () => {
  it("creates the playlist with the source's settings", async () => {
    open(false);
    fireEvent.click(await button("Create & run enhance"));

    await waitFor(() =>
      expect(sent(api)).toContain(`POST /v1/playlist/${OUTPUT}/run`),
    );
    expect(bodiesOf(api, "POST", "/v1/playlist")).toEqual([
      expect.objectContaining({
        name: "Enhanced",
        loops: 3,
        transitionTime: 1.5,
      }),
    ]);
  });

  it("does not create a playlist when the source can't be read", async () => {
    source = null;
    open(false);
    fireEvent.click(await button("Create & run enhance"));

    await waitFor(() =>
      expect(
        sent(api).filter((r) => r === `GET /v1/playlist/${SOURCE}`).length,
      ).toBeGreaterThan(1),
    );
    await button("Create & run enhance");
    expect(sent(api)).not.toContain("POST /v1/playlist");
  });

  it("keeps rerun disabled when nothing changed", async () => {
    open(true);
    await previewed();
    await waitFor(async () =>
      expect((await button("Rerun enhance")).disabled).toBe(true),
    );
  });

  it.each([
    ["loops", { loops: 5, transitionTime: 1.5 }],
    ["transitionTime", { loops: 3, transitionTime: 4 }],
    ["a cleared transitionTime", { loops: 3, transitionTime: null }],
  ])("reruns when only %s changed", async (_name, changed) => {
    source = changed;
    open(true);
    await screen.findByText(
      "Running will update loops and crossfade time from the source.",
    );
    const rerun = await button("Rerun enhance");
    expect(rerun.disabled).toBe(false);
    fireEvent.click(rerun);

    await waitFor(() =>
      expect(bodiesOf(api, "PUT", `/v1/playlist/${OUTPUT}`)).toEqual([
        expect.objectContaining(changed),
      ]),
    );
    await waitFor(async () =>
      expect((await button("Rerun enhance")).disabled).toBe(true),
    );
  });

  it("copies values changed since the page loaded", async () => {
    hasWork = true;
    open(true);
    await previewed();
    source = { loops: 9, transitionTime: 2 };
    fireEvent.click(await button("Rerun enhance"));

    await waitFor(() =>
      expect(bodiesOf(api, "PUT", `/v1/playlist/${OUTPUT}`)).toEqual([
        expect.objectContaining({ loops: 9, transitionTime: 2 }),
      ]),
    );
  });
});
