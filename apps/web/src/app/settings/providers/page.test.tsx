import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ProviderSettingsPage from "./page";

vi.mock("next/navigation", () => ({
  usePathname: () => "/settings/providers",
}));

vi.mock("@/stores/app-store", () => ({
  useAppStore: () => ({
    hydrated: true,
    hydrate: vi.fn(),
    refreshHealth: vi.fn(),
    apiHealth: { status: "ok", dependencies: { database: "ok", code_runner: "ok" } },
    sessions: [],
    providerConfigs: [
      {
        id: "cfg-1",
        name: "My OpenAI",
        providerId: "openai",
        baseUrl: "https://api.openai.com/v1",
        apiKey: "sk-1234567890abcdef",
        selectedModel: "gpt-4o-mini",
        availableModels: ["gpt-4o-mini"],
        isDefault: true,
        enabled: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ],
    upsertProviderConfig: vi.fn(),
    removeProviderConfig: vi.fn(),
    makeDefaultProvider: vi.fn(),
  }),
}));

describe("ProviderSettingsPage", () => {
  it("masks stored API keys and validates empty key submission", async () => {
    render(<ProviderSettingsPage />);

    // Full secret must never appear in the DOM; masked format must appear
    expect(screen.queryByText(/sk-1234567890abcdef/)).not.toBeInTheDocument();
    expect(screen.getByText(/sk-1••••cdef/)).toBeInTheDocument();

    // Submitting without an API key for OpenAI shows validation error
    fireEvent.click(screen.getByRole("button", { name: /Save Configuration/i }));
    await waitFor(() => {
      expect(screen.getByText(/OpenAI requires an API key/i)).toBeInTheDocument();
    });
  });
});
