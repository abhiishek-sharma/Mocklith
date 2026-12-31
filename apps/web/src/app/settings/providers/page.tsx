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
import { WorkspacePage } from "@/components/layout/workspace-page";
import { Alert, Switch } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { postJson } from "@/lib/api-client";
import {
  getProviderCatalogEntry,
  PROVIDER_CATALOG,
  providerConfigFormSchema,
} from "@/lib/providers/catalog";
import { maskApiKey, newId } from "@/lib/utils";
import { useAppStore } from "@/stores/app-store";
import type { ProviderConfig, ProviderId } from "@/types/mocklith";

interface FormState {
  editingId: string | null;
  name: string;
  providerId: ProviderId;
  baseUrl: string;
  apiKey: string;
  selectedModel: string;
  /** Undefined until the candidate decides. The first configuration becomes the default. */
  isDefault?: boolean;
  enabled: boolean;
}

function emptyForm(providerId: ProviderId = "openai"): FormState {
  const entry = getProviderCatalogEntry(providerId);
  return {
    editingId: null,
    name: `${entry.name} Primary`,
    providerId,
    baseUrl: entry.defaultBaseUrl,
    apiKey: "",
    selectedModel: entry.suggestedModels[0] ?? "",
    enabled: true,
  };
}

export default function ProviderSettingsPage() {
  const {
    providerConfigs,
    upsertProviderConfig,
    removeProviderConfig,
    makeDefaultProvider,
    apiHealth,
  } = useAppStore();

  const [form, setForm] = useState<FormState>(() => emptyForm());
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [statusMessage, setStatusMessage] = useState<{
    variant: "success" | "error" | "info";
    text: string;
  } | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);

  const catalogEntry = getProviderCatalogEntry(form.providerId);
  const isDefault = form.isDefault ?? providerConfigs.length === 0;
  const modelOptions = Array.from(
    new Set([
      ...catalogEntry.suggestedModels,
      // Models that a connection test found with this provider.
      ...providerConfigs
        .filter((config) => config.providerId === form.providerId)
        .flatMap((config) => config.availableModels),
    ]),
  );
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

    // A saved key belongs to one provider and must not be sent to another.
    const effectiveApiKey =
      form.apiKey.trim() || (existing?.providerId === form.providerId ? existing.apiKey : "");

    const parsed = providerConfigFormSchema.safeParse({
      name: form.name,
      providerId: form.providerId,
      baseUrl: form.baseUrl,
      apiKey: effectiveApiKey,
      selectedModel: form.selectedModel,
      isDefault: isDefault || providerConfigs.length === 0,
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
      id: existing?.id ?? newId(),
      name: parsed.data.name,
      providerId: parsed.data.providerId,
      baseUrl: parsed.data.baseUrl,
      apiKey: parsed.data.apiKey,
      selectedModel: parsed.data.selectedModel,
      availableModels: Array.from(
        new Set([
          parsed.data.selectedModel,
          ...(existing?.providerId === parsed.data.providerId ? existing.availableModels : []),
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
      text: `Saved "${record.name}" locally in this browser. Press Test to check that it works.`,
    });
    setForm(emptyForm(record.providerId));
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
      const result = await postJson<{
        ok: boolean;
        message: string;
        discovered_models?: string[];
      }>(
        "/api/v1/providers/test",
        {
          provider_id: config.providerId,
          base_url: config.baseUrl,
          api_key: config.apiKey,
          model: config.selectedModel,
        },
        "Connection test failed",
      );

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
    <WorkspacePage guidance="Connect the model you want me to use for interviews and reviews."
      title="AI Providers"
      subtitle="Connect Mocklith to an AI service with your own API key, or to a model on your computer."
      actions={<span className="editorial-pill gap-2"><span>Backend API</span><span>{apiHealth?.status === "ok" ? "Online" : apiHealth ? "Offline" : "Checking…"}</span></span>}
    >
      <div className="space-y-6">
        <Alert variant="info" className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
          <div className="space-y-1 text-xs leading-5">
            <p className="font-semibold text-brand">
              Your keys stay in this browser
            </p>
            <p>
              Mocklith does not save them on a server or put them in exports. Extensions and scripts
              that can read this page could read them, so use a key with a spending limit, and delete
              your data after you use a shared computer.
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
                      form.editingId &&
                      providerConfigs.find((c) => c.id === form.editingId)?.providerId === form.providerId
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
                    {modelOptions.map((model) => (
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
                    checked={isDefault}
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
                      onClick={() => setForm(emptyForm())}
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
                          onClick={() => {
                            if (window.confirm(`Delete "${config.name}" and its saved key from this browser?`)) void removeProviderConfig(config.id);
                          }}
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
    </WorkspacePage>
  );
}
