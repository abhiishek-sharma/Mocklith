"use client";

import { useState } from "react";
import {
  CheckCircle2,
  KeyRound,
  Pencil,
  Plus,
  ShieldAlert,
  Star,
  Trash2,
  Wifi,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Alert, Switch } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { API_BASE_URL } from "@/lib/api-client";
import {
  getProviderCatalogEntry,
  PROVIDER_CATALOG,
  providerConfigFormSchema,
} from "@/lib/providers/catalog";
import { maskApiKey } from "@/lib/utils";
import { useAppStore } from "@/stores/app-store";
import type { ProviderConfig, ProviderId } from "@/types/mocklith";

interface FormState {
  editingId: string | null;
  name: string;
  providerId: ProviderId;
  baseUrl: string;
  apiKey: string;
  selectedModel: string;
  isDefault: boolean;
  enabled: boolean;
}

function emptyForm(providerId: ProviderId = "openai", isFirst = false): FormState {
  const entry = getProviderCatalogEntry(providerId);
  return {
    editingId: null,
    name: `${entry.name} Primary`,
    providerId,
    baseUrl: entry.defaultBaseUrl,
    apiKey: "",
    selectedModel: entry.suggestedModels[0] ?? "",
    isDefault: isFirst,
    enabled: true,
  };
}

export default function ProviderSettingsPage() {
  const {
    providerConfigs,
    upsertProviderConfig,
    removeProviderConfig,
    makeDefaultProvider,
  } = useAppStore();

  const [form, setForm] = useState<FormState>(() => emptyForm("openai", true));
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [statusMessage, setStatusMessage] = useState<{
    variant: "success" | "error" | "info";
    text: string;
  } | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);

  const catalogEntry = getProviderCatalogEntry(form.providerId);
  const editing = providerConfigs.find((config) => config.id === form.editingId);
  const sameEndpoint = editing?.providerId === form.providerId && editing.baseUrl === form.baseUrl.trim();
  const suggestedModels = [...new Set([
    ...catalogEntry.suggestedModels,
    ...(sameEndpoint ? editing.availableModels.filter((model) => model !== editing.selectedModel) : []),
  ])];
  const groqReplacement = form.providerId === "groq" ? ({
    "llama-3.3-70b-versatile": "openai/gpt-oss-120b",
    "llama-3.1-8b-instant": "openai/gpt-oss-20b",
    "qwen-qwq-32b": "openai/gpt-oss-120b",
  } as Record<string, string>)[form.selectedModel] : undefined;

  function handleProviderChange(nextProviderId: ProviderId) {
    const entry = getProviderCatalogEntry(nextProviderId);
    setForm((prev) => ({
      ...prev,
      providerId: nextProviderId,
      name: prev.editingId ? prev.name : `${entry.name} Config`,
      baseUrl: entry.defaultBaseUrl,
      selectedModel: entry.suggestedModels[0] ?? "",
    }));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFormErrors({});
    setStatusMessage(null);

    const existing = form.editingId
      ? providerConfigs.find((c) => c.id === form.editingId)
      : undefined;

    const effectiveApiKey =
      form.apiKey.trim() || (existing ? existing.apiKey : "");

    const parsed = providerConfigFormSchema.safeParse({
      name: form.name,
      providerId: form.providerId,
      baseUrl: form.baseUrl,
      apiKey: effectiveApiKey,
      selectedModel: form.selectedModel,
      isDefault: form.isDefault || providerConfigs.length === 0,
      enabled: form.enabled,
    });

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0] ?? "form");
        nextErrors[field] = issue.message;
      }
      setFormErrors(nextErrors);
      return;
    }

    const now = new Date().toISOString();
    const sameConnection = existing?.providerId === parsed.data.providerId &&
      existing.baseUrl === parsed.data.baseUrl && existing.apiKey === parsed.data.apiKey;
    const sameModel = sameConnection && existing.selectedModel === parsed.data.selectedModel;
    const record: ProviderConfig = {
      id: existing?.id ?? crypto.randomUUID(),
      name: parsed.data.name,
      providerId: parsed.data.providerId,
      baseUrl: parsed.data.baseUrl,
      apiKey: parsed.data.apiKey,
      selectedModel: parsed.data.selectedModel,
      availableModels: Array.from(
        new Set([
          parsed.data.selectedModel,
          ...getProviderCatalogEntry(parsed.data.providerId).suggestedModels,
          ...(sameConnection ? existing.availableModels.filter((model) => model !== existing.selectedModel) : []),
        ]),
      ),
      isDefault: parsed.data.isDefault,
      enabled: parsed.data.enabled,
      lastTestedAt: sameModel ? existing.lastTestedAt : undefined,
      lastTestStatus: sameModel ? existing.lastTestStatus : undefined,
      lastTestMessage: sameModel ? existing.lastTestMessage : undefined,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    await upsertProviderConfig(record);
    setStatusMessage({
      variant: "success",
      text: `Saved "${record.name}" locally in IndexedDB. Full secret is masked.`,
    });
    setForm(emptyForm(record.providerId, false));
  }

  function startEdit(config: ProviderConfig) {
    setFormErrors({});
    setStatusMessage(null);
    setForm({
      editingId: config.id,
      name: config.name,
      providerId: config.providerId,
      baseUrl: config.baseUrl,
      apiKey: "",
      selectedModel: config.selectedModel,
      isDefault: config.isDefault,
      enabled: config.enabled,
    });
  }

  async function handleTestConnection(config: ProviderConfig) {
    setTestingId(config.id);
    setStatusMessage(null);
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/providers/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider_id: config.providerId,
          base_url: config.baseUrl,
          api_key: config.apiKey,
          model: config.selectedModel,
        }),
      });

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.detail || `Connection test failed (${response.status})`);
      }

      const result = (await response.json()) as {
        ok: boolean;
        message: string;
        discovered_models?: string[];
      };

      await upsertProviderConfig({
        ...config,
        availableModels: result.discovered_models?.length
          ? Array.from(new Set([config.selectedModel, ...result.discovered_models]))
          : config.availableModels,
        lastTestedAt: new Date().toISOString(),
        lastTestStatus: result.ok ? "ok" : "error",
        lastTestMessage: result.message,
      });

      setStatusMessage({
        variant: result.ok ? "success" : "error",
        text: `${config.name}: ${result.message}`,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Provider test endpoint unavailable";
      await upsertProviderConfig({
        ...config,
        lastTestedAt: new Date().toISOString(),
        lastTestStatus: "error",
        lastTestMessage: message,
      });
      setStatusMessage({
        variant: "error",
        text: `${config.name}: ${message}`,
      });
    } finally {
      setTestingId(null);
    }
  }

  return (
    <AppShell
      title="AI Provider Settings (BYOK)"
      subtitle="Configure your own API keys or local Ollama endpoints. Secrets stay in your browser."
    >
      <div className="space-y-6">
        <Alert variant="info" className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
          <div className="space-y-1 text-xs leading-5">
            <p className="font-semibold text-brand">
              Security Notice: Browser-Local Credential Storage
            </p>
            <p>
              Mocklith stores your API keys locally in browser IndexedDB and never persists them in
              a server database or exports them. However, browser storage is readable by
              JavaScript running on this origin and browser extensions with page access. Use
              scoped/budget-capped API keys, avoid untrusted extensions, and clear local data on
              shared machines.
            </p>
          </div>
        </Alert>

        {statusMessage && (
          <Alert variant={statusMessage.variant}>{statusMessage.text}</Alert>
        )}

        <div className="grid gap-6 lg:grid-cols-5">
          {/* Form */}
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Plus className="h-4 w-4" />
                {form.editingId ? "Edit Provider Configuration" : "Add Provider Configuration"}
              </CardTitle>
              <CardDescription>
                Save multiple configurations and switch anytime, even mid-interview.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSave} className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="providerId">
                    Provider
                  </label>
                  <Select
                    id="providerId"
                    value={form.providerId}
                    onChange={(e) => handleProviderChange(e.target.value as ProviderId)}
                  >
                    {PROVIDER_CATALOG.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </Select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="configName">
                    Configuration Label
                  </label>
                  <Input
                    id="configName"
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="e.g. Work OpenAI or Local Ollama"
                  />
                  {formErrors.name && (
                    <p className="mt-1 text-xs text-red-600">{formErrors.name}</p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="baseUrl">
                    Base URL
                  </label>
                  <Input
                    id="baseUrl"
                    value={form.baseUrl}
                    onChange={(e) => setForm((f) => ({ ...f, baseUrl: e.target.value }))}
                    placeholder={catalogEntry.defaultBaseUrl}
                  />
                  {formErrors.baseUrl && (
                    <p className="mt-1 text-xs text-red-600">{formErrors.baseUrl}</p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="apiKey">
                    API Key {catalogEntry.requiresApiKey ? "(required)" : "(optional for local)"}
                  </label>
                  <Input
                    id="apiKey"
                    type="password"
                    autoComplete="off"
                    value={form.apiKey}
                    onChange={(e) => setForm((f) => ({ ...f, apiKey: e.target.value }))}
                    placeholder={
                      form.editingId
                        ? "Leave blank to keep existing key"
                        : catalogEntry.requiresApiKey
                          ? "sk-..."
                          : "Optional"
                    }
                  />
                  {formErrors.apiKey && (
                    <p className="mt-1 text-xs text-red-600">{formErrors.apiKey}</p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="selectedModel">
                    Model ID
                  </label>
                  <Input
                    id="selectedModel"
                    list="suggested-models"
                    value={form.selectedModel}
                    onChange={(e) => setForm((f) => ({ ...f, selectedModel: e.target.value }))}
                    placeholder="Enter or pick a model"
                  />
                  <datalist id="suggested-models">
                    {suggestedModels.map((model) => (
                      <option key={model} value={model} />
                    ))}
                  </datalist>
                  {groqReplacement && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="mt-2"
                      onClick={() => setForm((current) => ({ ...current, selectedModel: groqReplacement }))}
                    >
                      Use {groqReplacement}
                    </Button>
                  )}
                  {formErrors.selectedModel && (
                    <p className="mt-1 text-xs text-red-600">{formErrors.selectedModel}</p>
                  )}
                </div>

                <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
                  <span className="text-xs font-medium text-slate-700">Set as default</span>
                  <Switch
                    label="Set as default"
                    checked={form.isDefault}
                    onCheckedChange={(checked) => setForm((f) => ({ ...f, isDefault: checked }))}
                  />
                </div>

                <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
                  <span className="text-xs font-medium text-slate-700">Enabled for selection</span>
                  <Switch
                    label="Enabled for selection"
                    checked={form.enabled}
                    onCheckedChange={(checked) => setForm((f) => ({ ...f, enabled: checked }))}
                  />
                </div>

                <div className="flex gap-2">
                  <Button type="submit" className="flex-1">
                    {form.editingId ? "Update Configuration" : "Save Configuration"}
                  </Button>
                  {form.editingId && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setForm(emptyForm("openai", false))}
                    >
                      Cancel
                    </Button>
                  )}
                </div>
              </form>
            </CardContent>
          </Card>

          {/* Saved Configurations */}
          <Card className="lg:col-span-3">
            <CardHeader>
              <CardTitle>Saved Configurations ({providerConfigs.length})</CardTitle>
              <CardDescription>
                Keys are always masked after saving and are never returned in exports or logs.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {providerConfigs.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
                  No AI provider configurations saved yet. Add one using the form.
                </div>
              ) : (
                providerConfigs.map((config) => (
                  <div
                    key={config.id}
                    className="rounded-xl border border-slate-200 p-4 transition-colors hover:border-slate-300"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-900">{config.name}</span>
                          <Badge variant="outline">
                            {getProviderCatalogEntry(config.providerId).name}
                          </Badge>
                          {config.isDefault && <Badge variant="primary">Default</Badge>}
                          {!config.enabled && <Badge variant="warning">Disabled</Badge>}
                          {config.lastTestStatus === "ok" && (
                            <Badge variant="success" className="gap-1">
                              <CheckCircle2 className="h-3 w-3" /> Verified
                            </Badge>
                          )}
                          {config.lastTestStatus === "error" && (
                            <Badge variant="destructive">Test Failed</Badge>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-slate-600">
                          Model: <code className="rounded bg-slate-100 px-1 py-0.5">{config.selectedModel}</code>
                          {" · "}Endpoint: <span className="text-slate-500">{config.baseUrl}</span>
                        </p>
                        <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                          <KeyRound className="h-3 w-3" />
                          Secret: {maskApiKey(config.apiKey)}
                        </p>
                        {config.lastTestMessage && (
                          <p className="mt-1 text-xs text-slate-500">{config.lastTestMessage}</p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={testingId === config.id}
                          onClick={() => void handleTestConnection(config)}
                        >
                          <Wifi className="h-3.5 w-3.5" />
                          {testingId === config.id ? "Testing..." : "Test"}
                        </Button>
                        {!config.isDefault && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void makeDefaultProvider(config.id)}
                          >
                            <Star className="h-3.5 w-3.5" />
                            Default
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Edit ${config.name}`}
                          onClick={() => startEdit(config)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Delete ${config.name}`}
                          onClick={() => void removeProviderConfig(config.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-red-600" />
                        </Button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
