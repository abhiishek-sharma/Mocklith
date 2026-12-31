import { describe, expect, it } from "vitest";
import { BUILT_IN_WAIT_MS, providerNotice, providerWait } from "./provider-wait";

describe("waiting for a person's own provider", () => {
  it("gives models minutes and the built-in steps seconds", () => {
    expect(providerWait([])).toBe(BUILT_IN_WAIT_MS);
    expect(providerWait([{ providerId: "openai" }])).toBeGreaterThanOrEqual(180_000);
    expect(providerWait([{ providerId: "openai" }, { providerId: "ollama" }])).toBeGreaterThanOrEqual(600_000);
  });

  it("tells a slow answer, a refusal and a skip apart", () => {
    expect(providerNotice(new Error("The request timed out. Please try again."), "Used X.")).toBe("Your provider took too long to answer. Used X.");
    expect(providerNotice(new Error("The API key was rejected."), "Used X.")).toBe("Your provider could not finish this step: The API key was rejected. Used X.");
    expect(providerNotice(new DOMException("Skipped", "AbortError"), "Used X.")).toBe("You skipped your provider. Used X.");
  });
});
