import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import DashboardPage from "./page";

vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard",
}));

vi.mock("@/stores/app-store", () => ({
  useAppStore: () => ({
    hydrated: true,
    hydrate: vi.fn(),
    refreshHealth: vi.fn(),
    apiHealth: { status: "ok", dependencies: { database: "ok", code_runner: "ok" } },
    preferences: {
      id: "default",
      saveHistory: true,
      telemetryConsent: false,
      allowProviderFallback: false,
      defaultInterviewType: "mixed",
      defaultIntensity: "standard",
      defaultCodingLanguage: "python",
      onboardingDismissed: false,
      updatedAt: "2026-01-01T00:00:00Z",
    },
    providerConfigs: [],
    reports: [],
    sessions: [
      {
        id: "sess-interrupted",
        title: "Staff Backend Engineer (technical)",
        status: "error_recoverable",
        jdRawText: "Staff Backend",
        jdSourceType: "text",
        currentStageIndex: 0,
        currentDifficulty: "intermediate",
        turns: [
          {
            id: "t1",
            turnIndex: 1,
            stageId: "stage-1",
            role: "interviewer",
            content: "Describe distributed locking trade-offs.",
            createdAt: "2026-01-01T00:00:00Z",
          },
        ],
        followUpStreak: 0,
        competencyCoverage: [],
        modelHistory: [],
        updatedAt: "2026-01-01T00:00:00Z",
      },
    ],
    updatePreferences: vi.fn(),
    removeSession: vi.fn(),
  }),
}));

describe("DashboardPage", () => {
  it("shows session recovery and free access without a provider warning", () => {
    render(<DashboardPage />);
    expect(screen.queryByText(/No active AI provider/i)).not.toBeInTheDocument();
    expect(screen.getByText("Free early access")).toBeVisible();
    expect(screen.getByRole("link", { name: "Manage saved roles and outcomes" })).toHaveAttribute("href", "/jobs?view=saved");
    expect(screen.getByText(/Resume Interrupted Sessions/i)).toBeInTheDocument();
    const resumeLink = screen.getByRole("link", { name: /^Resume$/i });
    expect(resumeLink).toHaveAttribute("href", "/interview/sess-interrupted");
  });
});
