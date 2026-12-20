"use client";

import { create } from "zustand";
import {
  clearAllLocalData,
  DEFAULT_PREFERENCES,
  deleteProviderConfig,
  deleteSession,
  getPreferences,
  listReports,
  listProviderConfigs,
  listSessions,
  savePreferences,
  saveProviderConfig,
  saveReport,
  saveSession,
  setDefaultProviderConfig,
} from "@/lib/db/dexie";
import type { ApiHealthResponse } from "@/lib/api-client";
import { fetchApiHealth } from "@/lib/api-client";
import type {
  AppPreferences,
  InterviewReport,
  InterviewSessionState,
  ProviderConfig,
} from "@/types/mocklith";

interface AppStoreState {
  hydrated: boolean;
  hydrating: boolean;
  preferences: AppPreferences;
  providerConfigs: ProviderConfig[];
  sessions: InterviewSessionState[];
  reports: InterviewReport[];
  apiHealth: ApiHealthResponse | null;
  apiHealthError: string | null;

  hydrate: () => Promise<void>;
  refreshHealth: () => Promise<void>;
  updatePreferences: (patch: Partial<Omit<AppPreferences, "id">>) => Promise<void>;
  upsertProviderConfig: (config: ProviderConfig) => Promise<void>;
  removeProviderConfig: (id: string) => Promise<void>;
  makeDefaultProvider: (id: string) => Promise<void>;
  upsertSession: (session: InterviewSessionState) => Promise<void>;
  removeSession: (id: string) => Promise<void>;
  upsertReport: (report: InterviewReport) => Promise<void>;
  clearAllData: () => Promise<void>;
}

export const useAppStore = create<AppStoreState>((set, get) => ({
  hydrated: false,
  hydrating: false,
  preferences: DEFAULT_PREFERENCES,
  providerConfigs: [],
  sessions: [],
  reports: [],
  apiHealth: null,
  apiHealthError: null,

  hydrate: async () => {
    if (get().hydrating) return;
    set({ hydrating: true });
    try {
      const [preferences, providerConfigs, sessions, reports] = await Promise.all([
        getPreferences(),
        listProviderConfigs(),
        listSessions(),
        listReports(),
      ]);
      set({
        hydrated: true,
        hydrating: false,
        preferences,
        providerConfigs,
        sessions,
        reports,
      });
    } catch {
      set({ hydrated: true, hydrating: false });
    }
  },

  refreshHealth: async () => {
    try {
      const health = await fetchApiHealth();
      set({ apiHealth: health, apiHealthError: null });
    } catch (err) {
      set({
        apiHealth: null,
        apiHealthError: err instanceof Error ? err.message : "Backend unreachable",
      });
    }
  },

  updatePreferences: async (patch) => {
    const next = await savePreferences(patch);
    set({ preferences: next });
  },

  upsertProviderConfig: async (config) => {
    await saveProviderConfig(config);
    const providerConfigs = await listProviderConfigs();
    set({ providerConfigs });
  },

  removeProviderConfig: async (id) => {
    await deleteProviderConfig(id);
    const providerConfigs = await listProviderConfigs();
    set({ providerConfigs });
  },

  makeDefaultProvider: async (id) => {
    await setDefaultProviderConfig(id);
    const providerConfigs = await listProviderConfigs();
    set({ providerConfigs });
  },

  upsertSession: async (session) => {
    await saveSession(session);
    const sessions = await listSessions();
    set({ sessions });
  },

  removeSession: async (id) => {
    await deleteSession(id);
    const [sessions, reports] = await Promise.all([listSessions(), listReports()]);
    set({ sessions, reports });
  },

  upsertReport: async (report) => {
    await saveReport(report);
    const reports = await listReports();
    set({ reports });
  },

  clearAllData: async () => {
    await clearAllLocalData();
    const preferences = await getPreferences();
    set({
      preferences,
      providerConfigs: [],
      sessions: [],
      reports: [],
    });
  },
}));
