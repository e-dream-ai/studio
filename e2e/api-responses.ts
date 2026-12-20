import { project, user } from "./sample-data";

export const SESSION_ENDPOINT = "GET /v2/auth/authenticate";

/** The `data` part of each API response the tested pages ask for. */
export const API_RESPONSES: Partial<Record<string, object>> = {
  "GET /v1/models": { models: [] },
  "GET /v1/provider-keys": { providerKey: null },
  "GET /v2/editor-projects": { projects: [project], count: 1 },
  [`GET /v2/editor-projects/${project.uuid}`]: { project },
  [`PUT /v2/editor-projects/${project.uuid}/lock`]: {},
  [`DELETE /v2/editor-projects/${project.uuid}/lock`]: {},
  [`GET /v1/user/${user.uuid}`]: { user },
};
