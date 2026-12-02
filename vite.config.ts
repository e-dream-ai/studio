import { execFileSync } from "node:child_process";
import { readdirSync, rmSync } from "node:fs";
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

// https://vitejs.dev/config/
export default defineConfig((env) => {
  const version = commitRef();
  const bugsnagKey = bugsnagKeyFor(env);

  return {
    server: { host: true, port: 5174, strictPort: true },
    preview: { port: 4174, strictPort: true },
    worker: { format: "es" },
    optimizeDeps: { exclude: ["@jsquash/webp"] },
    resolve: { tsconfigPaths: true },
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
