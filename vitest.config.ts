import { defineConfig } from "vitest/config";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import path from "path";

export default defineConfig({
  plugins: [svelte({ hot: !process.env.VITEST })],
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: "./vitest-setup.ts",
  },
  resolve: {
    alias: {
      $lib: path.resolve(__dirname, "./src/lib"),
      $src: path.resolve(__dirname, "./src"),
    },
  },
});
