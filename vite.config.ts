import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type ConfigEnv } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";
import { z } from "zod";

const MAIN_APP_DEV_ORIGIN = "http://localhost:5173";

const originSchema = z
  .url({ protocol: /^https?$/ })
  .transform((value) => new URL(value).origin);

const SHARED_PACKAGE = "@infinidream/shared";
const UNBUNDLED_DEPS = ["@jsquash/webp"];

const sharedManifest = z
  .object({
    dependencies: z.record(z.string(), z.string()),
    peerDependencies: z.record(z.string(), z.string()),
  })
  .parse(createRequire(import.meta.url)(`${SHARED_PACKAGE}/package.json`));

const sharedOptimizeDeps = {
  exclude: [SHARED_PACKAGE, ...UNBUNDLED_DEPS],
  include: [
    ...Object.keys(sharedManifest.dependencies)
      .filter(
        (name) => !name.startsWith("@types/") && !UNBUNDLED_DEPS.includes(name),
      )
      .map((name) => `${SHARED_PACKAGE} > ${name}`),
    ...Object.keys(sharedManifest.peerDependencies),
  ],
};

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

// https://vitejs.dev/config/
export default defineConfig((env) => ({
  server: { host: true, port: 5174, strictPort: true },
  preview: { port: 4174, strictPort: true },
  worker: { format: "es" },
  optimizeDeps: sharedOptimizeDeps,
  plugins: [react(), tsconfigPaths()],
  define: {
    "import.meta.env.VITE_COMMIT_REF": JSON.stringify(commitRef()),
    "import.meta.env.VITE_FRONTEND_URL": JSON.stringify(mainAppOrigin(env)),
  },
  build: { target: "esnext" },
}));
