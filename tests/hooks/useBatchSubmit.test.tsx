// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StudioJob } from "@infinidream/shared/types/studio.types";
import { useBatchSubmit } from "@/hooks/useBatchSubmit";
import { comboKeyOf, useStudioStore } from "@/stores/studio.store";
import { bodiesOf, failWith, fakeApi, type FakeApi } from "../helpers/fake-api";
import { createWrapper } from "../helpers/providers";

const job = (
  imageId: string,
  actionId: string,
  status: StudioJob["status"],
): StudioJob => ({
  imageId,
  actionId,
  dreamUuid: `old-${imageId}${actionId}`,
  jobType: "ltx-i2v",
  status,
});

describe("useBatchSubmit", () => {
  let api: FakeApi;
  let created: number;

  const submit = async () => {
    const { wrapper } = createWrapper();
    const { result } = renderHook(() => useBatchSubmit(), { wrapper });
    await act(() => result.current.submit());
    return result;
  };
  const prompts = () =>
    bodiesOf(api, "POST", "/v1/dream").map((body) => {
      const { prompt, source_dream_uuid } = JSON.parse(
        (body as { prompt: string }).prompt,
      ) as { prompt: string; source_dream_uuid: string };
      return `${source_dream_uuid}:${prompt}`;
    });

  beforeEach(() => {
    created = 0;
    api = fakeApi();
    api.mockImplementation(({ url }) =>
      url === "/v1/models"
        ? { data: { models: [] } }
        : { data: { dream: { uuid: `new-${++created}`, status: "queue" } } },
    );
    const store = useStudioStore.getState();
    store.resetSession();
    useStudioStore.setState({
      images: [
        { uuid: "i1", url: "", name: "One", status: "processed" },
        { uuid: "i2", url: "", name: "Two", status: "processed" },
        { uuid: "i3", url: "", name: "Uploading", status: "processing" },
      ],
      actions: [
        { id: "A", prompt: "zoom" },
        { id: "B", prompt: "pan" },
        { id: "C", prompt: "  " },
      ],
    });
  });

  afterEach(cleanup);

  it("renders every checked cell of finished images and real prompts", async () => {
    await submit();

    expect(prompts()).toEqual(["i1:zoom", "i1:pan", "i2:zoom", "i2:pan"]);
    expect(useStudioStore.getState().jobs).toHaveLength(4);
    expect(useStudioStore.getState().activeTab).toBe("generate");
  });

  it("leaves out unchecked, rendering and finished cells", async () => {
    useStudioStore.setState({
      excludedCombos: new Set([comboKeyOf("i1", "A")]),
      jobs: [job("i1", "B", "processing"), job("i2", "A", "processed")],
    });

    await submit();

    expect(prompts()).toEqual(["i2:pan"]);
  });

  it("renders a finished cell again when picked, and keeps the old clip in history", async () => {
    useStudioStore.setState({
      jobs: [job("i2", "A", "processed")],
      rerenderCombos: new Set([comboKeyOf("i2", "A")]),
    });

    await submit();

    const { jobs, historyJobs } = useStudioStore.getState();
    expect(prompts()).toContain("i2:zoom");
    expect(
      jobs.filter((j) => j.imageId === "i2" && j.actionId === "A"),
    ).toEqual([
      expect.objectContaining({ dreamUuid: expect.stringMatching(/^new-/) }),
    ]);
    expect(historyJobs.map((j) => j.dreamUuid)).toEqual(["old-i2A"]);
  });

  it("goes on after one fails", async () => {
    const answer = api.getMockImplementation()!;
    api
      .mockImplementationOnce(answer)
      .mockImplementationOnce(() => failWith(500));
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    await submit();

    expect(prompts()).toHaveLength(4);
    expect(useStudioStore.getState().jobs).toHaveLength(3);
  });

  it("stays on the tab when nothing was queued", async () => {
    useStudioStore.setState({ activeTab: "actions" });
    api.mockImplementation(({ url }) =>
      url === "/v1/models" ? { data: { models: [] } } : failWith(500),
    );
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    const result = await submit();

    expect(useStudioStore.getState().activeTab).toBe("actions");
    expect(result.current.isSubmitting).toBe(false);
  });

  it("sends a duration every action can use", async () => {
    useStudioStore.setState({
      videoGenParams: {
        ...useStudioStore.getState().videoGenParams,
        duration: 10,
      },
      actions: [
        {
          id: "A",
          prompt: "zoom",
          highNoiseLoras: [{ path: "lora", scale: 1 }],
        },
      ],
    });

    await submit();

    const sentParams = bodiesOf(api, "POST", "/v1/dream").map(
      (body) => JSON.parse((body as { prompt: string }).prompt) as object,
    );
    expect(sentParams).not.toEqual([]);
    for (const params of sentParams) {
      expect(params).not.toMatchObject({ duration: 10 });
    }
  });
});
