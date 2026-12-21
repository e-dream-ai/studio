import { AxiosError, AxiosHeaders } from "axios";
import { vi } from "vitest";
import { axiosClient } from "@infinidream/shared/client/axios.client";

export type ApiRequest = {
  method: string;
  url: string;
  data?: unknown;
  params?: unknown;
};

class HttpFailure {
  readonly status: number;
  readonly data: unknown;

  constructor(status: number, data: unknown) {
    this.status = status;
    this.data = data;
  }
}

/** Return this from a fake API to answer a request with an error status. */
export const failWith = (status: number, data?: unknown) =>
  new HttpFailure(status, data);

/**
 * Answers every request of the shared `axiosClient` with what the returned
 * mock returns; its interceptors still run.
 */
export const fakeApi = () => {
  const respond = vi.fn<(request: ApiRequest) => unknown>(({ method, url }) => {
    throw new Error(`request without a fake answer: ${method} ${url}`);
  });

  axiosClient.defaults.adapter = async (config) => {
    const result = await respond({
      method: (config.method ?? "get").toUpperCase(),
      url: config.url ?? "",
      data:
        typeof config.data === "string" ? JSON.parse(config.data) : config.data,
      params: config.params,
    });
    const response = {
      status: 200,
      statusText: "",
      headers: new AxiosHeaders(),
      config,
    };
    if (result instanceof HttpFailure) {
      const { status, data } = result;
      // shared bundles its own copy of axios, so its config type is not ours.
      throw new AxiosError("Request failed", undefined, config as never, null, {
        ...response,
        status,
        data,
      } as never);
    }
    return { ...response, data: result };
  };

  return respond;
};

export type FakeApi = ReturnType<typeof fakeApi>;

/** The requests a fake API got, as `METHOD url`, for short assertions. */
export const sent = (api: FakeApi) =>
  api.mock.calls.map(([{ method, url }]) => `${method} ${url}`);

/** The body of the requests a fake API got with this method and URL. */
export const bodiesOf = (api: FakeApi, method: string, url: string) =>
  api.mock.calls
    .map(([request]) => request)
    .filter((request) => request.method === method && request.url === url)
    .map((request) => request.data);
