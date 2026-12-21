# AGENTS.md

Guidance for coding agents working in this repository.

## What this is

infinidream studio: the projects page and the five editors (flow, action, enhance, deforum, morph). A React 19 single-page app built with Vite, TypeScript (strict), React Router 7, TanStack Query 5, styled-components 6 and Zustand.

It is one of three repos:

| Repo                  | What it is                                                                 |
| --------------------- | -------------------------------------------------------------------------- |
| `e-dream-ai/studio`   | This app                                                                   |
| `e-dream-ai/frontend` | The main app: feed, playlists, dreams, remote control, profile and sign-in |
| `e-dream-ai/shared`   | `@infinidream/shared`, the package with the code both apps use             |

Studio and the main app run on different hosts and never import each other. Anything both need goes into `@infinidream/shared`.

## Commands

```bash
pnpm install
pnpm dev             # dev server on http://localhost:5174
pnpm build           # production build (tsc + vite build --mode prod)
pnpm build:stage     # staging build (vite build --mode stage)
pnpm serve           # preview the build on :4174
pnpm test            # vitest, single run
pnpm test:watch
pnpm test:coverage   # details in coverage/index.html
pnpm test:e2e        # build the app and open its pages in a browser
pnpm type-check      # the app, the unit tests, the browser tests and the Vite/Vitest configs
pnpm lint
pnpm lint:fix
pnpm prettier:check
pnpm prettier
```

## Quality gates

CI (`.github/workflows/ci.yml`) runs these on every pull request and on pushes to `main` and `stage`. All must pass:

1. `pnpm lint`
2. `pnpm type-check`
3. `pnpm prettier:check`
4. `pnpm test:coverage`; the totals are on the run's page
5. `pnpm test:e2e`: the production build and the browser smoke test
6. `pnpm peers check`
7. The `Build of shared` job: `package.json` points at `#build/main` and the lockfile pins a commit on it

A commit hook (Husky + lint-staged) runs ESLint and Prettier on staged files.

## Browser smoke test

`e2e/smoke.e2e.ts` opens the projects page and every editor in Chromium with Playwright. `playwright.config.ts` makes the production build, serves it on :4174 and sets the variables the build needs, so local `.env` values are not used. No backend is involved: `e2e/fixtures.ts` answers every request from `e2e/api-responses.ts` and `e2e/sample-data.ts`. The `frontend` repo has the same setup for its pages.

- Run `pnpm exec playwright install chromium` once before the first local run. Port 4174 must be free.
- A test fails when the page throws, logs a console error or sends a request without a mock. The failure names the request; add its response to `e2e/api-responses.ts`.
- The router catches render crashes, so each test must look for something only the working page shows.
- The sample data is fixed, so these tests do not notice when the real API changes.
- When a test fails in CI, the run has a `smoke-test-traces-attempt-<n>` artifact, one per attempt, kept for 7 days. Open a trace with `pnpm exec playwright show-trace <trace.zip>`.

## Layout

```
src/
├── main.tsx                  # Entry: configures the shared package, i18n and telemetry, then renders App
├── app.tsx                   # SharedProviders + the router
├── shared-config.ts          # Passes the VITE_ variables to the shared package
├── styled-theme.d.ts         # Types props.theme from the shared package's theme
├── studio-projects.page.tsx  # The projects page
├── studio.page.tsx           # The editor page (all five editors)
├── routes/                   # Router, StudioGuard, links to the main app
├── components/               # Editor and project components (flat folder, name.tsx + name.styled.tsx)
├── stores/                   # Zustand stores: studio, flow, enhance, deforum, morph
├── hooks/
├── constants/
└── utils/

tests/                        # Unit tests, in the same folders as the code they cover
e2e/                          # The browser smoke test
```

- **Path alias:** `@/*` maps to `src/*`.
- **pnpm settings** (dependency overrides, the trust policy, peer dependency rules) are in `pnpm-workspace.yaml`, not in `package.json`. pnpm waits a day before it installs a newly published version of a package. `trustPolicy: no-downgrade` refuses a version published with weaker provenance than an earlier version of the same package; `trustPolicyExclude` lists the exceptions that were checked by hand. Each override only raises the versions of one package that have a security advisory; `pnpm audit --fix` adds them.
- **Node:** `devEngines.runtime` in `package.json` makes pnpm download Node 26 and run the scripts with it, whatever Node is installed. The lockfile holds the exact version. npm and `npx` do not download it and stop with `EBADDEVENGINES` on any other Node version, so run tools with `pnpm exec <tool>`; the commit hook does.
- **Vite:** `vite.config.ts` resolves the `@/` alias with `resolve.tsconfigPaths`. `legacy.inconsistentCjsInterop` is on because `@infinidream/shared` default-imports `react-ga4` and `@ramonak/react-progress-bar` in a way Vite 8 only resolves with it; remove it once the package no longer does.
- **Source maps:** a Cloudflare Pages build (`CF_PAGES=1`) that has `VITE_BUGSNAG_API_KEY` builds hidden source maps, uploads them to Bugsnag with the BugSnag CLI (`pnpm dlx`, the commit as app version) and deletes them from `dist`, so they are never served. Any other build makes no source maps. A failed upload prints a warning and does not fail the build.
- **Unit tests:** they live in `tests/`, never next to the code. The test for `src/utils/image-names.ts` is `tests/utils/image-names.test.ts`. Tests import and mock the code with the `@/` alias. `pnpm type-check` covers them through `tests/tsconfig.json`; when a value may be missing, narrow it with `expect.assert(value)`. A test of a hook that needs a DOM starts with `// @vitest-environment jsdom` and uses `@testing-library/react`; `tests/helpers` has a fake API for the shared `axiosClient`, a fake socket and `createWrapper`, which gives a hook a signed-in user, a query client and a router.
- **Routes:** studio lives at the root of its host. `/` is the projects page, `/:editorId` a new project and `/:editorId/:projectUuid` an open one. The paths come from `STUDIO_ROUTES`, `buildStudioEditorPath` and `buildStudioProjectPath` in `@infinidream/shared/constants/routes.constants`.
- **Sign-in:** studio has no sign-in pages. `StudioGuard` (`src/routes/studio-guard.tsx`) sends a logged-out visitor to the main app's `/signin?returnTo=<studio URL>` and a non-creator to the main app's home. The main app sends the user back after login. If studio is still logged out right after coming back, it shows a sign-in prompt and does not redirect again (`src/routes/main-app.ts`).
- **Links to main-app pages** (dream, playlist, profile, home): use `MainAppLink` from the shared package, not React Router's `Link`. Studio passes `VITE_FRONTEND_URL` to `SharedProviders` as `mainAppOrigin`, which makes `MainAppLink` render an absolute link. Use `Link` only for studio's own routes.
- **Translations:** studio has no strings file. A string read by studio code goes into the shared package's `src/i18n/en.json`.

## State

| Layer               | Tool                             | Purpose                                             |
| ------------------- | -------------------------------- | --------------------------------------------------- |
| Server state        | React Query 5                    | API data, caching, mutations (hooks in the package) |
| Global client state | React context (from the package) | Auth, socket, modals, permissions, job progress     |
| Local client state  | Zustand (`src/stores`)           | Studio, flow, enhance, deforum and morph sessions   |

## Shared package (`@infinidream/shared`)

API hooks, auth, socket, providers, UI components, styles and translations. Its source, conventions and own `AGENTS.md` are in the `e-dream-ai/shared` repo. Studio installs the compiled build from GitHub (`github:e-dream-ai/shared#build/main`), and the lockfile pins the exact build commit.

- Import it by deep path to a module: `@infinidream/shared/api/auth/useLogout`. There are no barrel or `index.ts` files.
- **Changing shared code:** change it in the `shared` repo. A merge to its `main` updates `build/main`. Then the `bump apps` workflow in `shared` opens a pull request from `bump/shared` into `stage` here, which merges itself when the checks pass. Do not add commits to that branch, the workflow overwrites it. If it fails, make a pull request with both the update (`pnpm up @infinidream/shared`) and the changes this app needs. To try an unmerged branch, use `#build/<branch>`; CI does not let that be merged. The `Build of shared` job allows only `#build/main`, plus `#build/hotfix/*` in a pull request into `main` that does not come from `stage`, and it checks that the commit the lockfile pins is on that build branch. After a hotfix, merge `main` back into `stage` and run `pnpm add "github:e-dream-ai/shared#build/main"` there before the next release.
- **Working on both at once:** run `SHARED_LOCAL=1 pnpm dev` with `shared` cloned next to this repo and its dependencies installed. Vite reads `../shared/src` and dedupes the peers of `shared` (the `localShared` plugin in `vite.config.ts`, which is active only in the dev server). Builds never use it, and type checks still see the installed package.
- **Peers of `shared`** (React, React DOM, React Query and so on) have exact versions, the same in `shared` and both apps. Upgrade them in `shared` first. `pnpm peers check` in CI fails on a mismatch; Dependabot ignores them here.
- **Image encoding worker:** `src/shared-config.ts` imports the package's worker with Vite's `?worker` suffix (`@infinidream/shared/utils/image-encode/image-encode.worker?worker`) and passes `createImageEncodeWorker` to `configureShared()`. The package never creates the worker itself, so Vite pre-bundles it like any other dependency. Without the factory, images upload without being resized to WebP. `vite.config.ts` sets `worker.format` to `es` (the worker loads its encoder with a dynamic import) and keeps `@jsquash/webp` out of pre-bundling, as jSquash asks.
- The package reads no `VITE_` variables. `src/shared-config.ts` passes them: `configureSharedFromEnv()` (API and socket URLs, version, environment, image encoding worker) and `TELEMETRY_KEYS` for `startTelemetry()`.
- **Bootstrap:** `main.tsx` calls `configureSharedFromEnv()` first, then `initI18n()` and `startTelemetry()`, which returns the error boundary, and renders `StyledProvider` and `OfflineHandler`. `app.tsx` renders `ToastRoot` and `SharedProviders`, which owns the order of the query client, auth, modal root, permissions, socket, desktop presence and job progress providers. Studio passes `onLogin`, `onLogoutSuccess`, `onUnauthorized` and `mainAppOrigin`.

## Conventions

- **React Query 5:** hooks take one options object. `isPending` is true while there is no data, including for disabled queries. Use `placeholderData: keepPreviousData`. Queries have no `onSuccess`/`onError`; react to data in an effect.
- **Query keys:** build them with the factories in `@infinidream/shared/api/*/*.keys`. Keep each key's first element unchanged; job progress invalidates by it.
- **Job tracking:** editors follow renders to completion with `useJobTracking` (`@infinidream/shared/hooks/useJobTracking`). They pass the pending uuids, a `getStatus` reader and an `onUpdate` writer for their own store. Do not add another `JOB_PROGRESS_EVENT` listener.
- **Playback presence:** "is a client connected to play on" comes from `usePlaybackPresence()` and `useDesktopPresence()` in the package. The video player lives in the main app only.
- **styled-components 6:** pseudo-selectors need `&` (`&:hover`, not `:hover`). `StyledProvider` supplies the theme, the global style, v5-style prop filtering and vendor prefixes. Only the package imports `styled-react-modal`.
- **Refs:** pass `ref` as a normal prop; do not add `forwardRef` components.
- **401 handling:** the package's `useHttpInterceptors` logs the user out on any 401; studio's `onUnauthorized` then sends them to the main app's sign-in.
- **Zod 4:** pass a message as the second argument or as `error`; `required_error` and `invalid_type_error` are silently ignored.
- **Toasts:** `react-toastify` 11 injects its own stylesheet; do not import its CSS.
- **Code style:** Prettier with 2-space indent, semicolons and double quotes. Unused variables are an error. In `src` two type-aware rules also run: `no-floating-promises` (await a promise, or mark it with `void` when it is not awaited on purpose) and `no-misused-promises`.
- **TypeScript**: `verbatimModuleSyntax` (a type-only import must use `import type`), `erasableSyntaxOnly` (no enums, namespaces or constructor parameter properties) and `noUncheckedIndexedAccess` (`list[i]` and `record[key]` are `T | undefined`; narrow them, do not use `!`).

## Environment variables

All browser-accessible variables use the `VITE_` prefix. Locally they come from `.env` (see `.env.example`); on the hosting they are set per project.

| Variable                 | Purpose                                                                    |
| ------------------------ | -------------------------------------------------------------------------- |
| `VITE_BACKEND_URL`       | API base URL, for example `http://localhost:8080/api/v1`                   |
| `VITE_SOCKET_URL`        | WebSocket URL, for example `ws://localhost:8080`                           |
| `VITE_FRONTEND_URL`      | Origin of the main app. Studio uses it for sign-in and links to main pages |
| `VITE_BUGSNAG_API_KEY`   | Bugsnag error tracking                                                     |
| `VITE_GA_MEASUREMENT_ID` | Google Analytics                                                           |
| `VITE_GTM_ID`            | Google Tag Manager                                                         |

- A build fails when `VITE_FRONTEND_URL` is missing or is not an http(s) URL. The dev and preview servers fall back to `http://localhost:5173`.
- `vite.config.ts` also injects `VITE_COMMIT_REF` (the short git commit), `VITE_BRANCH` and `VITE_BUILD_DATE` at build time. The package sends the commit as the client version, and the footer (`components/studio-footer`) shows all three.
- The local backend only accepts requests from origins it knows, so it needs `STUDIO_URL=http://localhost:5174` in its env.
- Build modes are `development`, `stage` and `prod` (not "production"). The build scripts set `NODE_ENV=production` for `vite build`, so a `NODE_ENV` in `.env` or in the hosting's variables cannot ship React's development build.

## Deployment

Cloudflare Pages, one project per environment, each building this repo with `pnpm build` and serving `dist`. Pages serves `index.html` for every path that is not a file, as long as the build has no top-level `404.html`, so there is no `_redirects` file. Build settings and variables live in the Cloudflare dashboard.

`public/_headers` sets the response headers Pages sends: the app may not be shown inside a frame (`frame-ancestors`), plus `nosniff`, a referrer policy and a permissions policy that turns off camera, microphone and location. The content security policy in it is report-only: the browser logs what it would block in the console and blocks nothing. When the app starts loading scripts, styles, fonts or frames from a new origin, add the origin there.

## Local development with the rest of the stack

1. `backend`: `pnpm dev`, with `STUDIO_URL=http://localhost:5174` in its env
2. `frontend` (main app, needed to sign in): `pnpm dev` on :5173
3. This repo: `pnpm dev` on :5174
