import { useEffect, useState } from "react";
import { apiFetch, readApiResult } from "@/lib/api-client";
import { toRuntimeProviderPayload } from "@/lib/mappers";
import { GROQ_QWEN_MODEL } from "@/lib/providers/catalog";
import { useAppStore } from "@/stores/app-store";

const qwenPrefix = "groq-qwen:";
const localOption = "device-local-coach";
const bridgeOption = "device-coach-hosted-bridge";

/** Which AI model grades answers. Everything else in Learn works without one. */
export function useGrader() {
  const { hydrated, preferences, providerConfigs, updatePreferences } = useAppStore();
  const [local, setLocal] = useState<{ model: string; installed: boolean } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let poll: number | undefined;
    async function check() {
      try {
        const response = await apiFetch("/api/v1/coach/local-model", { signal: controller.signal, cache: "no-store" });
        const status = await readApiResult<{ model: string; installed: boolean }>(response, "Could not check the local model");
        if (controller.signal.aborted) return;
        setLocal(status);
        if (status.model && !status.installed) poll = window.setTimeout(check, 20000);
      } catch {
        if (!controller.signal.aborted) setLocal({ model: "", installed: false });
      }
    }
    void check();
    return () => {
      controller.abort();
      window.clearTimeout(poll);
    };
  }, []);

  const configs = providerConfigs.filter((config) => config.enabled);
  const groq = configs.filter((config) => config.providerId === "groq");
  const bridge = local?.model && !local.installed ? groq.find((config) => config.isDefault) ?? groq[0] : undefined;
  const localModel = local?.installed ? local.model : "";
  const chosen = preferences.coachProviderConfigId ?? (localModel ? localOption : bridge ? bridgeOption : "");
  const useLocal = chosen === localOption;
  const useBridge = chosen === bridgeOption && !!bridge;
  const qwenId = chosen.startsWith(qwenPrefix) ? chosen.slice(qwenPrefix.length) : undefined;
  const models = useBridge && bridge ? [
    { ...bridge, selectedModel: GROQ_QWEN_MODEL, isDefault: true, lastTestStatus: undefined },
    { ...bridge, id: `${bridge.id}-coach-backup`, selectedModel: "openai/gpt-oss-20b", isDefault: false, lastTestStatus: undefined },
  ] : qwenId ? groq.filter((config) => config.id === qwenId).map((config) => ({ ...config, selectedModel: GROQ_QWEN_MODEL }))
    : chosen ? configs.filter((config) => config.id === chosen) : configs;
  const available = useLocal ? !!localModel : models.length > 0;

  const options = [
    { value: "", label: "Use app provider settings" },
    ...(bridge ? [{ value: bridgeOption, label: "Automatic · Groq while local Qwen downloads" }] : []),
    ...(localModel ? [{ value: localOption, label: `${localModel} · Local Ollama` }] : []),
    ...(chosen && !available ? [{ value: chosen, label: "Saved model unavailable" }] : []),
    ...configs.map((config) => ({ value: config.id, label: `${config.name} · ${config.selectedModel}` })),
    ...groq.map((config) => ({ value: qwenPrefix + config.id, label: `Qwen 3.8 27B · Groq · ${config.name}` })),
  ];

  return {
    ready: hydrated && local !== null,
    available: local !== null && available,
    chosen,
    options,
    choose: (value: string) => updatePreferences({ coachProviderConfigId: value === bridgeOption ? undefined : value }),
    payload: {
      use_local_model: useLocal,
      provider_configs: useLocal ? [] : models.map(toRuntimeProviderPayload),
      allow_fallback: useBridge || (!chosen && preferences.allowProviderFallback),
    },
  };
}
