import { expect, it } from "vitest";
import { jobBoards } from "./job-boards";

it("lists every career page once", () => {
  expect(new Set(jobBoards.map(({ system, slug }) => `${system}:${slug.toLowerCase()}`)).size).toBe(jobBoards.length);
  expect(jobBoards.length).toBeGreaterThan(300);
  expect(jobBoards.every(({ slug, employer }) => /^[\w-]+$/.test(slug) && employer.trim())).toBe(true);
});
