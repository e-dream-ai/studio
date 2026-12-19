# infinidream studio

The studio web app: the projects page and the five editors (flow, action, enhance, deforum and morph). It runs on its own host, next to the main app ([e-dream-ai/frontend](https://github.com/e-dream-ai/frontend)), and uses the same backend and login.

The code it has in common with the main app comes from `@infinidream/shared`, installed from its own repo ([e-dream-ai/shared](https://github.com/e-dream-ai/shared)).

## Requirements

- Node 26 (see `.nvmrc`; pnpm also downloads it to run the scripts)
- pnpm 12 (see `packageManager` in `package.json`)

## Run locally

```bash
cp .env.example .env   # then fill in the values
pnpm install
pnpm dev
```

Studio runs on [http://localhost:5174](http://localhost:5174).

Studio has no sign-in page of its own. It sends a logged-out visitor to the main app, so to log in locally you also need:

- the main app from `e-dream-ai/frontend` on `http://localhost:5173` (`pnpm dev` there)
- the backend, with `STUDIO_URL=http://localhost:5174` in its env, so it accepts requests from studio

## Environment variables

| Variable                 | Purpose                                                                    |
| ------------------------ | -------------------------------------------------------------------------- |
| `VITE_BACKEND_URL`       | API base URL, for example `http://localhost:8080/api/v1`                   |
| `VITE_SOCKET_URL`        | WebSocket URL, for example `ws://localhost:8080`                           |
| `VITE_FRONTEND_URL`      | Origin of the main app. Studio uses it for sign-in and links to main pages |
| `VITE_BUGSNAG_API_KEY`   | Bugsnag error tracking                                                     |
| `VITE_GA_MEASUREMENT_ID` | Google Analytics                                                           |
| `VITE_GTM_ID`            | Google Tag Manager                                                         |

A build fails when `VITE_FRONTEND_URL` is missing or is not an http(s) URL. The dev and preview servers fall back to `http://localhost:5173`.

## Commands

```bash
pnpm dev             # dev server on :5174
pnpm build           # production build (tsc + vite build --mode prod) into dist
pnpm build:stage     # staging build (vite build --mode stage)
pnpm serve           # preview the build on :4174
pnpm test            # vitest, single run
pnpm test:watch
pnpm type-check
pnpm lint
pnpm prettier:check
```

CI (`.github/workflows/ci.yml`) runs lint, type check, Prettier, tests and a build on every pull request and on pushes to `main` and `stage`. It also checks the peer dependency versions and which build of `shared` is installed.

## Shared code

Anything studio and the main app both need lives in `@infinidream/shared`. Change it in the `shared` repo. Every push there compiles the branch to a matching build branch, and this app installs `github:e-dream-ai/shared#build/main`. The lockfile pins one exact build, and it is updated automatically: after a merge to `shared`, a pull request named "Update shared to ..." opens into `stage` here and merges itself when the checks pass. If it fails, make a pull request with both the update (`pnpm up @infinidream/shared`) and the changes this app needs.

**Working on both at once:** clone `shared` next to this repo, run `pnpm install` in it, and start this app with:

```bash
SHARED_LOCAL=1 pnpm dev
```

Vite then reads `../shared/src`, and edits there show in the browser by themselves. The dev server does not start if the two repos have different versions of a package they must share. Type checks still use the installed `shared`, so before merging, test against the build of your `shared` branch:

```bash
pnpm add "github:e-dream-ai/shared#build/<branch>"
```

Once `shared` is merged, switch back with `pnpm add "github:e-dream-ai/shared#build/main"`. CI does not let a feature build be merged, and it checks that the lockfile pins a commit of `build/main`.

**Urgent production fix:** when `shared`'s `main` has changes that are not ready, branch `hotfix/xyz` in `shared` from the commit production uses, and open a pull request into `main` here with `pnpm add "github:e-dream-ai/shared#build/hotfix/xyz"`. CI allows a hotfix build only in a pull request into `main` that does not come from `stage`. Afterwards merge the fix into `shared`'s `main`, merge `main` back into `stage` here, and switch `stage` back to `#build/main` before the next release.

React, React Query and the other peer dependencies of `shared` have exact versions, the same in `shared` and both apps. Upgrade them in `shared` first, then here together with the new build.

## Deployment

Cloudflare Pages builds this repo: build command `pnpm build`, output directory `dist`. The environment variables above are set per Pages project in the Cloudflare dashboard.

## License

[AGPL-3.0](LICENSE)
