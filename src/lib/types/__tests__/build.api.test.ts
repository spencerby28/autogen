import { describe, it, expect } from "vitest";
import { BuildBaseRequestSchema, BuildComboRequestSchema } from "../build.api";

// Helper factories ---------------------------------------------------
const makeBasePayload = () => ({
  runId: "RUN-123",
  filenames: ["IGU Frame", "Insulated Glass Unit (IGU)"],
});

const makeComboPayload = () => ({
  runId: "RUN-123",
  parent: { itemId: "012345", revision: "00" },
  children: [
    { itemId: "012346", revision: "00" },
    { itemId: "012347", revision: "01" },
  ],
});

describe("Build API zod schemas", () => {
  it("accepts valid base payload", () => {
    expect(() => BuildBaseRequestSchema.parse(makeBasePayload())).not.toThrow();
  });

  it("rejects base payload with no runId", () => {
    expect(() =>
      BuildBaseRequestSchema.parse({ ...makeBasePayload(), runId: "" })
    ).toThrow();
  });

  it("accepts valid combo payload", () => {
    expect(() =>
      BuildComboRequestSchema.parse(makeComboPayload())
    ).not.toThrow();
  });

  it("rejects combo payload with bad itemId", () => {
    const bad = {
      ...makeComboPayload(),
      parent: { itemId: "abc", revision: "00" },
    };
    expect(() => BuildComboRequestSchema.parse(bad)).toThrow();
  });
});
