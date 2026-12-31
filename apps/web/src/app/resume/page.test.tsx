import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import ResumePage from "./page";

const postJson = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-client", () => ({ postJson }));
vi.mock("next/navigation", () => ({ usePathname: () => "/resume", useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/saved-documents", () => ({ SavedDocuments: () => null }));
vi.mock("@/stores/app-store", () => {
  const state = {
    hydrated: true, hydrate: vi.fn(), refreshHealth: vi.fn(), apiHealth: { status: "ok" },
    preferences: { allowProviderFallback: false }, providerConfigs: [], updatePreferences: vi.fn(), sessions: [], reports: [],
  };
  return { useAppStore: (pick?: (value: typeof state) => unknown) => pick ? pick(state) : state };
});

it("shows what a draft changed and which skills the job names that the resume lacks", async () => {
  postJson.mockResolvedValue({
    edits: [{ section: "Experience", change: "Led the team.", reason: "Stronger.", repository: "", warnings: ["“Led” claims a bigger part than your resume does."] }],
    draft: { name: "Asha Rao", contact: [], sections: [] },
    warnings: [{ kind: "date", text: "2019", message: "The date 2019 is not in your resume." }],
    latex: "x",
  });
  render(<ResumePage />);
  fireEvent.change(screen.getByLabelText("Resume text"), { target: { value: "Asha Rao\nBackend engineer. Built APIs in Java and PostgreSQL." } });
  fireEvent.change(screen.getByLabelText(/Target job description/), { target: { value: "Backend Engineer\nRequired skills: Java, Kubernetes" } });
  fireEvent.click(screen.getByRole("button", { name: /^review/i }));
  expect(await screen.findByText("The date 2019 is not in your resume.")).toBeDefined();
  expect(screen.getByText(/claims a bigger part/)).toBeDefined();
  expect(screen.getByText("Required: Kubernetes")).toBeDefined();
});
