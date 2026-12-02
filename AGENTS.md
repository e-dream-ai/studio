# AGENTS.md

Guidance for coding agents working in this repository.

## What this is

infinidream studio: the projects page and the four editors (flow, action, enhance, deforum). A React 19 single-page app built with Vite, TypeScript (strict), React Router 7, TanStack Query 5, styled-components 6 and Zustand.

It is one of three repos:

| Repo                  | What it is                                                                 |
| --------------------- | -------------------------------------------------------------------------- |
| `e-dream-ai/studio`   | This app                                                                   |
| `e-dream-ai/frontend` | The main app: feed, playlists, dreams, remote control, profile and sign-in |
| `e-dream-ai/shared`   | `@infinidream/shared`, the npm package with the code both apps use         |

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
pnpm type-check      # the app and the Vite/Vitest configs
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
4. `pnpm test`
5. `pnpm build` (needs `VITE_FRONTEND_URL`)
6. A smoke test: `pnpm serve` and load the home page on :4174

A commit hook (Husky + lint-staged) runs ESLint and Prettier on staged files.

## Layout

```
src/
├── main.tsx                  # Entry: configures the shared package, i18n and telemetry, then renders App
├── app.tsx                   # SharedProviders + the router
├── shared-config.ts          # Passes the VITE_ variables to the shared package
├── styled-theme.d.ts         # Types props.theme from the shared package's theme
├── studio-projects.page.tsx  # The projects page
├── studio.page.tsx           # The editor page (all four editors)
├── routes/                   # Router, StudioGuard, links to the main app
├── components/               # Editor and project components (flat folder, name.tsx + name.styled.tsx)
├── stores/                   # Zustand stores: studio, flow, enhance, deforum
├── hooks/
├── constants/
└── utils/

tests/                        # All tests, in the same folders as the code they cover
```

- **Path alias:** `@/*` maps to `src/*`.
- **pnpm settings** (dependency overrides, peer dependency rules, which packages may run install scripts) are in `pnpm-workspace.yaml`, not in `package.json`.
- **Tests:** they live in `tests/`, never next to the code. The test for `src/utils/image-names.ts` is `tests/utils/image-names.test.ts`. Tests import and mock the code with the `@/` alias. `pnpm type-check` does not cover them.
- **Routes:** studio lives at the root of its host. `/` is the projects page, `/:editorId` a new project and `/:editorId/:projectUuid` an open one. The paths come from `STUDIO_ROUTES`, `buildStudioEditorPath` and `buildStudioProjectPath` in `@infinidream/shared/constants/routes.constants`.
- **Sign-in:** studio has no sign-in pages. `StudioGuard` (`src/routes/studio-guard.tsx`) sends a logged-out visitor to the main app's `/signin?returnTo=<studio URL>` and a non-creator to the main app's home. The main app sends the user back after login. If studio is still logged out right after coming back, it shows a sign-in prompt and does not redirect again (`src/routes/main-app.ts`).
- **Links to main-app pages** (dream, playlist, profile, home): use `MainAppLink` from the shared package, not React Router's `Link`. Studio passes `VITE_FRONTEND_URL` to `SharedProviders` as `mainAppOrigin`, which makes `MainAppLink` render an absolute link. Use `Link` only for studio's own routes.
- **Translations:** studio has no strings file. A string read by studio code goes into the shared package's `src/i18n/en.json`.

## State

| Layer               | Tool                             | Purpose                                             |
| ------------------- | -------------------------------- | --------------------------------------------------- |
| Server state        | React Query 5                    | API data, caching, mutations (hooks in the package) |
| Global client state | React context (from the package) | Auth, socket, modals, permissions, job progress     |
| Local client state  | Zustand (`src/stores`)           | Studio, flow, enhance and deforum editor sessions   |

## Shared package (`@infinidream/shared`)

API hooks, auth, socket, providers, UI components, styles and translations. Its source, conventions and own `AGENTS.md` are in the `e-dream-ai/shared` repo. Studio installs it from npm at an exact version.

- Import it by deep path to a module: `@infinidream/shared/api/auth/useLogout`. There are no barrel or `index.ts` files.
- **Changing shared code:** change it in the `shared` repo. Every merge to its `main` publishes the next patch version to npm. Then run `pnpm up @infinidream/shared --latest` here.
- **Trying a change before it is published:** run `pnpm build` in a local clone of `shared` and link it with `pnpm link ../shared`. Run `pnpm build` in `shared` after each change, and undo the link with `pnpm install` before committing.
- Vite must not pre-bundle the package, so its image encoding worker resolves: `vite.config.ts` lists it in `optimizeDeps.exclude`. Its own dependencies then have to be pre-bundled by name, because some are CommonJS (for example `debug` under `socket.io-client`) and the dev server cannot serve those as-is: the page stays white with "does not provide an export named default". `vite.config.ts` reads the package's `package.json` and adds each dependency as `@infinidream/shared > name`, and each peer dependency by name, to `optimizeDeps.include`, so a new dependency in the package needs no change here.
- The package reads no `VITE_` variables. `src/shared-config.ts` passes them: `configureSharedFromEnv()` (API and socket URLs, version, environment) and `TELEMETRY_KEYS` for `startTelemetry()`.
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
- **Code style:** Prettier with 2-space indent, semicolons and double quotes. Unused variables are an error.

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
- `vite.config.ts` also injects `VITE_COMMIT_REF` (the short git commit) at build time; the package sends it as the client version.
- The local backend only accepts requests from origins it knows, so it needs `STUDIO_URL=http://localhost:5174` in its env.
- Build modes are `development`, `stage` and `prod` (not "production"). The build scripts set `NODE_ENV=production` for `vite build`, so a `NODE_ENV` in `.env` or in the hosting's variables cannot ship React's development build.

## Deployment

Cloudflare Pages, one project per environment, each building this repo with `pnpm build` and serving `dist`. Pages serves `index.html` for every path that is not a file, as long as the build has no top-level `404.html`, so there is no `_redirects` file. Build settings and variables live in the Cloudflare dashboard.

## Local development with the rest of the stack

1. `backend`: `pnpm dev`, with `STUDIO_URL=http://localhost:5174` in its env
2. `frontend` (main app, needed to sign in): `pnpm dev` on :5173
3. This repo: `pnpm dev` on :5174
