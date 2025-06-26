// vitest-setup.ts
import "@testing-library/svelte/vitest";
import { cleanup } from "@testing-library/svelte";
import { afterEach, vi } from "vitest";

afterEach(() => cleanup());

// ---------------------------------------------------------------------------
// Mock `fetch` in Vitest so calls to relative URLs (e.g. "/api/db") do not
// throw "Invalid URL" errors when running in the Node test environment.
// ---------------------------------------------------------------------------

if (typeof process !== "undefined" && process.env.VITEST) {
  const originalFetch = globalThis.fetch;

  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof Request
        ? input.url
        : String(input);

    // If the request targets a relative path, return a dummy successful response
    // so application code under test can proceed without hitting a live server.
    if (url.startsWith("/")) {
      return Promise.resolve(
        new Response("Not Found", {
          status: 404,
          headers: { "Content-Type": "text/plain" },
        })
      );
    }

    // Delegate all absolute-URL requests to the real fetch implementation.
    return originalFetch(input as any, init as any);
  }) as typeof fetch;
}
