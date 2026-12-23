import { afterEach, describe, expect, it, vi } from "vitest";
import { postJson, toJson } from "./api-client";

function respond(status: number, body: string) {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(body, { status })));
}

describe("API errors", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    [502, JSON.stringify({ detail: "Quota exceeded" }), "Quota exceeded"],
    [
      422,
      JSON.stringify({ detail: [{ loc: ["body", "jd_text"], msg: "Too long" }] }),
      "Analysis failed: jd text: Too long",
    ],
    [500, "Internal Server Error", "Analysis failed (500)"],
  ])("turns a %i response into a sentence", async (status, body, message) => {
    respond(status, body);
    await expect(postJson("/x", {}, "Analysis failed")).rejects.toThrow(message);
  });

  it("mends text that holds half an emoji", () => {
    expect(toJson({ answer: "Done \ud83d and \ud83d\ude80" })).toBe('{"answer":"Done \ufffd and \ud83d\ude80"}');
  });

  it("says when the API is not running", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(postJson("/x", {}, "Analysis failed")).rejects.toThrow(/Could not reach the Mocklith API/);
  });
});
