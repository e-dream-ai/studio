import type { User } from "@infinidream/shared/types/auth.types";
import type { EditorProject } from "@infinidream/shared/types/editor-project.types";
import { MEDIA_URL } from "./urls";

// Made-up data in the shape the API returns. The types keep it in step with
// what the app expects, not with what the backend really sends.

const CREATED_AT = "2026-01-15T12:00:00.000Z";
const TIMESTAMPS = { created_at: CREATED_AT, updated_at: CREATED_AT };

export const user: User = {
  id: 1,
  uuid: "11111111-1111-4111-8111-111111111111",
  email: "smoke-test@example.com",
  name: "Smoke Tester",
  role: { id: 2, name: "creator-group" },
  nsfw: false,
  quota: 1_000_000_000,
  ...TIMESTAMPS,
};

export const project: EditorProject = {
  uuid: "44444444-4444-4444-8444-444444444444",
  editorId: "flow",
  name: "Sample project",
  revision: 1,
  schemaVersion: 1,
  thumbnail: `${MEDIA_URL}/project.png`,
  playlist: null,
  owner: { uuid: user.uuid, name: "Smoke Tester", avatar: null },
  canEdit: true,
  archivedAt: null,
  state: {},
  ...TIMESTAMPS,
};
