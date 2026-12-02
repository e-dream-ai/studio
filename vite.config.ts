import { execFileSync } from "node:child_process";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type ConfigEnv } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";
import { z } from "zod";

const MAIN_APP_DEV_ORIGIN = "http://localhost:5173";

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

// https://vitejs.dev/config/
export default defineConfig((env) => ({
  server: { host: true, port: 5174, strictPort: true },
  preview: { port: 4174, strictPort: true },
  worker: { format: "es" },
  optimizeDeps: { exclude: ["@jsquash/webp", "@infinidream/shared"] },
  plugins: [react(), tsconfigPaths()],
  define: {
    "import.meta.env.VITE_COMMIT_REF": JSON.stringify(commitRef()),
    "import.meta.env.VITE_FRONTEND_URL": JSON.stringify(mainAppOrigin(env)),
  },
  build: { target: "esnext" },
}));
