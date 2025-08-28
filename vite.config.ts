import { sentrySvelteKit } from "@sentry/sveltekit";
import tailwindcss from "@tailwindcss/vite";
import { sveltekit } from "@sveltejs/kit/vite";
import { defineConfig } from "vite";
import Inspect from "vite-plugin-inspect";

export default defineConfig({
  plugins: [
    sentrySvelteKit({
      sourceMapsUploadOptions: {
        org: "cover-technologies-inc",
        project: "autogen-oh",
      },
    }),
    tailwindcss(),
    sveltekit(),
    Inspect(),
  ],

  server: {
    allowedHosts: [
      "mn96y6ytcj-1.aardvark-gray.ts.net"
    ],
    proxy: {
      // Python API proxy
      "/api/python": {
        target: "http://localhost:8000",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/python/, ""),
        configure: (proxy, options) => {
          proxy.on("error", (err, req, res) => {
            console.error("Python API proxy error:", err);
          });
        },
      },
      // Atlantis API proxy
      "/api/atlantis": {
        target: "http://100.84.182.72:60807",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/atlantis/, ""),
        configure: (proxy, options) => {
          proxy.on("error", (err, req, res) => {
            console.error("Atlantis API proxy error:", err);
          });
        },
      },
      // Poseidon API proxy
      "/api/poseidon": {
        target: "http://localhost:8000",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/poseidon/, ""),
        configure: (proxy, options) => {
          proxy.on("error", (err, req, res) => {
            console.error("Poseidon API proxy error:", err);
          });
        },
      },
    },
  },

  preview: {
    proxy: {
      "/api/python": {
        target: "http://localhost:8000",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/python/, ""),
      },
      "/api/atlantis": {
        target: "http://100.84.182.72:60807",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/atlantis/, ""),
      },
      "/api/poseidon": {
        target: "http://localhost:8000",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/poseidon/, ""),
      },
    },
  },
});
