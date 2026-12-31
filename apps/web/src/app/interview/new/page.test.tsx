import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import NewInterviewPage from "./page";

Object.defineProperty(window, "scrollTo", { value: () => {} });

const postJson = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-client", async original => ({ ...(await original<object>()), postJson }));
vi.mock("next/navigation", () => ({ usePathname: () => "/interview/new", useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/saved-documents", () => ({ SavedDocuments: () => null }));
vi.mock("@/components/interview/granite-option", () => ({
  GraniteOption: () => null, handOffGranite: vi.fn(), useGranite: () => ({ checked: false }),
}));
vi.mock("@/stores/app-store", () => {
  const state = {
    hydrated: true, hydrate: vi.fn(), refreshHealth: vi.fn(), apiHealth: { status: "ok" }, sessions: [], reports: [],
    preferences: { allowProviderFallback: false, saveHistory: false, defaultInterviewType: "technical", defaultIntensity: "standard" },
    providerConfigs: [{ id: "own", name: "Own", providerId: "ollama", baseUrl: "http://localhost:11434", selectedModel: "m", availableModels: [], isDefault: true, enabled: true }],
    updatePreferences: vi.fn(),
  };
  return { useAppStore: (pick?: (value: typeof state) => unknown) => pick ? pick(state) : state };
});

const plan = { role_title: "Backend Engineer", interview_type: "technical", stages: [{ id: "s", title: "REST", category: "technical", competencies: ["REST"] }] };

beforeEach(() => { postJson.mockReset(); sessionStorage.clear(); });

it("plans the interview without the person's provider when that provider fails", async () => {
  postJson.mockImplementation(async (_path: string, payload: { provider_configs: unknown[] }) => {
    if (payload.provider_configs.length) throw new Error("The model is not loaded.");
    return { plan };
  });
  render(<NewInterviewPage />);
  fireEvent.change(await screen.findByLabelText("Job Description Text"), { target: { value: "Backend Engineer\nBuild reliable APIs in Python." } });
  fireEvent.click(screen.getByRole("button", { name: /Analyze JD & Continue/ }));
  expect(await screen.findByText(/could not finish this step: The model is not loaded. Using details extracted/)).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: /Skip Experience/ }));
  fireEvent.click(await screen.findByRole("button", { name: /Configure Interview & Generate Plan/ }));
  expect(await screen.findByText(/This is the built-in plan/)).toBeDefined();
  expect(await screen.findByText(/Interview Plan: Backend Engineer/)).toBeDefined();
});

it("waits for a slow provider until the person moves on", async () => {
  let signal: AbortSignal | undefined;
  postJson.mockImplementation((_path: string, _payload: object, _failure: string, _key: string, given: AbortSignal) => new Promise((_, reject) => {
    signal = given;
    given.addEventListener("abort", () => reject(given.reason));
  }));
  render(<NewInterviewPage />);
  fireEvent.change(await screen.findByLabelText("Job Description Text"), { target: { value: "Backend Engineer\nBuild reliable APIs in Python." } });
  fireEvent.click(screen.getByRole("button", { name: /Analyze JD & Continue/ }));
  await waitFor(() => expect(signal).toBeDefined());
  expect(signal!.aborted).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Continue without it" }));
  expect(await screen.findByText(/You skipped your provider/)).toBeDefined();
});
