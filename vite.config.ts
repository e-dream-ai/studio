import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type ConfigEnv, type Plugin } from "vite";
import { z } from "zod";

const MAIN_APP_DEV_ORIGIN = "http://localhost:5173";
const BUGSNAG_CLI = "@bugsnag/cli@3.10.7";

const originSchema = z
  .url({ protocol: /^https?$/ })
  .transform((value) => new URL(value).origin);

const commitRef = () => {
  try {
    return execFileSync("git", ["rev-parse", "--short", "HEAD"], {
      stdio: ["ignore", "pipe", "ignore"],
    })
      .toString()
      .trim();
  } catch {
    return "unknown";
  }
};

const mainAppOrigin = ({ mode, command }: ConfigEnv) => {
  const configured = loadEnv(mode, process.cwd(), "VITE_").VITE_FRONTEND_URL;
  const fallback = command === "serve" ? MAIN_APP_DEV_ORIGIN : undefined;
  const origin = originSchema.safeParse(configured || fallback);

  if (!origin.success) {
    throw new Error(
      `VITE_FRONTEND_URL must be set to an http(s) URL to build in "${mode}" mode. Received: ${JSON.stringify(
        configured,
      )}`,
    );
  }

  return origin.data;
};

const bugsnagKeyFor = ({ mode, command }: ConfigEnv) =>
  command === "build" && process.env.CF_PAGES === "1"
    ? loadEnv(mode, process.cwd(), "VITE_").VITE_BUGSNAG_API_KEY || undefined
    : undefined;

const sourceMapUpload = (apiKey: string, appVersion: string): Plugin => {
  let outDir = "dist";

  return {
    name: "source-map-upload",
    apply: "build",
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    writeBundle() {
      try {
        execFileSync(
          "pnpm",
          [
            "dlx",
            "--allow-build=@bugsnag/cli",
            BUGSNAG_CLI,
            "upload",
            "js",
            `--api-key=${apiKey}`,
            `--version-name=${appVersion}`,
            "--base-url=*/",
            "--overwrite",
            "--retries=2",
            outDir,
          ],
          { stdio: "inherit" },
        );
      } catch {
        this.warn("Source maps were not uploaded to Bugsnag.");
      }

      for (const file of readdirSync(outDir, {
        recursive: true,
        encoding: "utf8",
      })) {
        if (file.endsWith(".map")) rmSync(join(outDir, file));
      }
    },
  };
};

// With SHARED_LOCAL=1 the dev server reads ../shared/src instead of the
// installed package, so an edit there shows at once. Both repos have their own
// node_modules, so the packages that must exist only once (the peers of shared)
// are taken from this app, which needs to have the versions shared expects.
const localShared = ({ command, isPreview }: ConfigEnv) => {
  if (process.env.SHARED_LOCAL !== "1" || command !== "serve" || isPreview) {
    return undefined;
  }

  const root = import.meta.dirname;
  const shared = resolve(root, "../shared");
  const readPackage = (dir: string) =>
    z
      .object({
        version: z.string(),
        peerDependencies: z.record(z.string(), z.string()).default({}),
      })
      .parse(JSON.parse(readFileSync(join(dir, "package.json"), "utf8")));

  const peers = readPackage(shared).peerDependencies;
  const mismatches = Object.entries(peers).flatMap(([name, wanted]) => {
    const { version } = readPackage(join(root, "node_modules", name));
    return version === wanted
      ? []
      : [`${name}: shared needs ${wanted}, this app has ${version}`];
  });

  if (mismatches.length > 0) {
    throw new Error(
      `../shared does not match this app:\n${mismatches.join("\n")}`,
    );
  }

  return {
    cacheDir: "node_modules/.vite-shared-local",
    dedupe: Object.keys(peers),
    alias: [
      {
        find: /^@infinidream\/shared\/(.*)$/,
        replacement: `${shared}/src/$1`,
      },
    ],
    fs: { allow: [root, shared] },
  };
};

// https://vitejs.dev/config/
export default defineConfig((env) => {
  const version = commitRef();
  const bugsnagKey = bugsnagKeyFor(env);
  const local = localShared(env);

  return {
    cacheDir: local?.cacheDir,
    server: { host: true, port: 5174, strictPort: true, fs: local?.fs },
    preview: { port: 4174, strictPort: true },
    worker: { format: "es" },
    optimizeDeps: { exclude: ["@jsquash/webp"] },
    resolve: {
      tsconfigPaths: true,
      dedupe: local?.dedupe,
      alias: local?.alias,
    },
    legacy: { inconsistentCjsInterop: true },
    build: { sourcemap: bugsnagKey ? "hidden" : false },
    plugins: [
      react(),
      bugsnagKey ? sourceMapUpload(bugsnagKey, version) : null,
    ],
    define: {
      "import.meta.env.VITE_COMMIT_REF": JSON.stringify(version),
      "import.meta.env.VITE_FRONTEND_URL": JSON.stringify(mainAppOrigin(env)),
    },
  };
});
