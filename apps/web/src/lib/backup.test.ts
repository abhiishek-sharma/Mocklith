import { describe, expect, it } from "vitest";
import { parseBackup } from "@/lib/backup";

const job = { title: "Engineer", jobUrl: "https://a.example/1", applyUrl: "https://a.example/1/apply" };
const backup = (extra: object) => JSON.stringify({ exportedAt: "2026-12-01T00:00:00.000Z", ...extra });

describe("parseBackup", () => {
  it("reads a backup, with missing parts as empty", () => {
    const tables = parseBackup(backup({ jobApplications: [{ id: "1", updatedAt: "2026", job }] }));
    expect(tables.jobApplications).toHaveLength(1);
    expect(tables.sessions).toEqual([]);
  });

  it.each([
    ["other text", "hello"],
    ["another app's file", "{}"],
    ["a damaged interview", backup({ sessions: [{ id: "1", title: "x" }] })],
    ["a link that runs code", backup({ jobApplications: [{ id: "1", updatedAt: "2026", job: { ...job, applyUrl: "javascript:alert(1)" } }] })],
  ])("refuses %s", (_name, text) => {
    expect(() => parseBackup(text)).toThrow("not a Mocklith backup");
  });
});
