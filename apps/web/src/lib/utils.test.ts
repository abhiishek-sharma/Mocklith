import { afterEach, expect, it, vi } from "vitest";
import { newId } from "./utils";

afterEach(() => vi.unstubAllGlobals());

it("makes valid IDs when the page is opened over plain HTTP by address", () => {
  // Browsers offer crypto.randomUUID only on https and localhost.
  vi.stubGlobal("crypto", { getRandomValues: crypto.getRandomValues.bind(crypto) });
  const ids = new Set(Array.from({ length: 100 }, newId));
  expect(ids.size).toBe(100);
  for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});
