import { z } from "zod";
import type { ProviderCatalogEntry, ProviderId } from "@/types/mocklith";

export const GROQ_QWEN_MODEL = "qwen/qwen3.8-27b";

export const PROVIDER_CATALOG: ProviderCatalogEntry[] = [
  {
    id: "openai",
    name: "OpenAI",
    defaultBaseUrl: "https://api.openai.com/v1",
    requiresApiKey: true,
    supportsStreaming: true,
    supportsJsonSchema: true,
    supportsModelDiscovery: true,
    suggestedModels: ["gpt-4.1", "gpt-4.1-mini", "gpt-4o", "gpt-4o-mini", "o4-mini"],
  },
  {
    id: "anthropic",
    name: "Anthropic",
    defaultBaseUrl: "https://api.anthropic.com/v1",
    requiresApiKey: true,
    supportsStreaming: true,
    supportsJsonSchema: false,
    supportsModelDiscovery: true,
    suggestedModels: ["claude-sonnet-4-20250514", "claude-3-7-sonnet-latest", "claude-3-5-haiku-latest"],
  },
  {
    id: "gemini",
    name: "Google Gemini",
    defaultBaseUrl: "https://generativelanguage.googleapis.com/v1beta",
    requiresApiKey: true,
    supportsStreaming: true,
    supportsJsonSchema: true,
    supportsModelDiscovery: true,
    suggestedModels: ["gemini-2.5-pro", "gemini-2.5-flash", "gemini-2.0-flash"],
  },
  {
    id: "groq",
    name: "Groq",
    defaultBaseUrl: "https://api.groq.com/openai/v1",
    requiresApiKey: true,
    supportsStreaming: true,
    supportsJsonSchema: false,
    supportsModelDiscovery: true,
    suggestedModels: ["openai/gpt-oss-120b", "openai/gpt-oss-20b", GROQ_QWEN_MODEL],
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    defaultBaseUrl: "https://openrouter.ai/api/v1",
    requiresApiKey: true,
    supportsStreaming: true,
    supportsJsonSchema: true,
    supportsModelDiscovery: true,
    suggestedModels: [
      "openai/gpt-4o-mini", "anthropic/claude-3.5-sonnet", "google/gemini-2.5-flash",
      "z-ai/glm-5.3:free", "openrouter/free",
    ],
  },
  {
    id: "together",
    name: "Together AI",
    defaultBaseUrl: "https://api.together.xyz/v1",
    requiresApiKey: true,
    supportsStreaming: true,
    supportsJsonSchema: false,
    supportsModelDiscovery: true,
    suggestedModels: [
      "meta-llama/Llama-3.3-70B-Instruct-Turbo",
      "Qwen/Qwen2.5-Coder-32B-Instruct",
    ],
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    defaultBaseUrl: "https://api.deepseek.com",
    requiresApiKey: true,
    supportsStreaming: true,
    supportsJsonSchema: false,
    supportsModelDiscovery: true,
    suggestedModels: ["deepseek-flash", "deepseek-v4-pro"],
  },
  {
    id: "mistral",
    name: "Mistral",
    defaultBaseUrl: "https://api.mistral.ai/v1",
    requiresApiKey: true,
    supportsStreaming: true,
    supportsJsonSchema: true,
    supportsModelDiscovery: true,
    suggestedModels: ["mistral-large-latest", "mistral-small-latest", "codestral-latest"],
  },
  {
    id: "ollama",
    name: "Ollama (Local)",
    defaultBaseUrl: "http://localhost:11434/v1",
    requiresApiKey: false,
    supportsStreaming: true,
    supportsJsonSchema: false,
    supportsModelDiscovery: true,
    suggestedModels: ["llama3.1:8b", "qwen3.5:4b", "deepseek-r1:8b", "qwen2.5-coder:7b", "mistral:7b"],
  },
  {
    id: "custom",
    name: "Custom OpenAI-Compatible",
    defaultBaseUrl: "http://localhost:8080/v1",
    requiresApiKey: false,
    supportsStreaming: true,
    supportsJsonSchema: false,
    supportsModelDiscovery: true,
    suggestedModels: [],
  },
];

export function getProviderCatalogEntry(providerId: ProviderId): ProviderCatalogEntry {
  return PROVIDER_CATALOG.find((entry) => entry.id === providerId) ?? PROVIDER_CATALOG[0];
}

export const providerConfigFormSchema = z
  .object({
    name: z.string().trim().min(2, "Configuration name must be at least 2 characters").max(60),
    providerId: z.enum([
      "openai",
      "anthropic",
      "gemini",
      "groq",
      "openrouter",
      "together",
      "deepseek",
      "mistral",
      "ollama",
      "custom",
    ]),
    baseUrl: z
      .string()
      .trim()
      .url("Base URL must be a valid http(s) URL"),
    apiKey: z.string().trim(),
    selectedModel: z.string().trim().min(1, "Please select or enter a model ID"),
    isDefault: z.boolean().default(false),
    enabled: z.boolean().default(true),
  })
  .superRefine((data, ctx) => {
    const entry = getProviderCatalogEntry(data.providerId);
    if (entry.requiresApiKey && !data.apiKey) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `${entry.name} requires an API key`,
        path: ["apiKey"],
      });
    }
  });

export type ProviderConfigFormValues = z.infer<typeof providerConfigFormSchema>;
