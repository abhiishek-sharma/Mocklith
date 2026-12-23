import Dexie, { type Table } from "dexie";
import type {
  AppPreferences,
  CandidateProfile,
  InterviewDraft,
  InterviewReport,
  InterviewSessionState,
  ProviderConfig,
} from "@/types/mocklith";

export class MocklithDatabase extends Dexie {
  providerConfigs!: Table<ProviderConfig, string>;
  preferences!: Table<AppPreferences, string>;
  candidateProfiles!: Table<CandidateProfile, string>;
  sessions!: Table<InterviewSessionState, string>;
  reports!: Table<InterviewReport, string>;

  constructor() {
    super("mocklith_local_db");
    this.version(1).stores({
      providerConfigs: "id, providerId, isDefault, enabled, updatedAt",
      preferences: "id",
      candidateProfiles: "id, updatedAt",
      sessions: "id, status, updatedAt, completedAt",
      reports: "id, sessionId, generatedAt",
    });
  }
}

export const db = new MocklithDatabase();

export const DEFAULT_PREFERENCES: AppPreferences = {
  id: "default",
  saveHistory: true,
  telemetryConsent: false,
  allowProviderFallback: false,
  defaultInterviewType: "mixed",
  defaultIntensity: "standard",
  defaultCodingLanguage: "python",
  onboardingDismissed: false,
  updatedAt: new Date(0).toISOString(),
};

export async function getPreferences(): Promise<AppPreferences> {
  const existing = await db.preferences.get("default");
  if (existing) return existing;
  const created: AppPreferences = {
    ...DEFAULT_PREFERENCES,
    updatedAt: new Date().toISOString(),
  };
  await db.preferences.put(created);
  return created;
}

export async function savePreferences(
  patch: Partial<Omit<AppPreferences, "id">>,
): Promise<AppPreferences> {
  const current = await getPreferences();
  const next: AppPreferences = {
    ...current,
    ...patch,
    id: "default",
    updatedAt: new Date().toISOString(),
  };
  await db.preferences.put(next);
  return next;
}

export async function listProviderConfigs(): Promise<ProviderConfig[]> {
  return db.providerConfigs.orderBy("updatedAt").reverse().toArray();
}

export async function saveProviderConfig(config: ProviderConfig): Promise<void> {
  await db.transaction("rw", db.providerConfigs, async () => {
    if (config.isDefault) {
      const existing = await db.providerConfigs.toArray();
      for (const item of existing) {
        if (item.id !== config.id && item.isDefault) {
          await db.providerConfigs.update(item.id, { isDefault: false });
        }
      }
    }
    await db.providerConfigs.put(config);
  });
}

export async function deleteProviderConfig(id: string): Promise<void> {
  await db.providerConfigs.delete(id);
}

export async function setDefaultProviderConfig(id: string): Promise<void> {
  await db.transaction("rw", db.providerConfigs, async () => {
    const existing = await db.providerConfigs.toArray();
    for (const item of existing) {
      await db.providerConfigs.update(item.id, {
        isDefault: item.id === id,
        updatedAt: item.id === id ? new Date().toISOString() : item.updatedAt,
      });
    }
  });
}

export async function listCandidateProfiles(): Promise<CandidateProfile[]> {
  return db.candidateProfiles.orderBy("updatedAt").reverse().toArray();
}

export async function saveCandidateProfile(profile: CandidateProfile): Promise<void> {
  await db.candidateProfiles.put(profile);
}

export async function listSessions(): Promise<InterviewSessionState[]> {
  return db.sessions.orderBy("updatedAt").reverse().toArray();
}

export async function getSession(id: string): Promise<InterviewSessionState | undefined> {
  return db.sessions.get(id);
}

export async function saveSession(session: InterviewSessionState): Promise<void> {
  await db.sessions.put({
    ...session,
    updatedAt: new Date().toISOString(),
  });
}

/** Save unsent work without marking the session as changed. */
export async function saveSessionDraft(id: string, draft: InterviewDraft): Promise<void> {
  await db.sessions.update(id, { draft });
}

export async function deleteSession(id: string): Promise<void> {
  await db.transaction("rw", db.sessions, db.reports, db.candidateProfiles, async () => {
    const session = await db.sessions.get(id);
    // The saved profile holds resume details, so it goes with the interview it was made for.
    if (session?.candidateProfile) await db.candidateProfiles.delete(session.candidateProfile.id);
    await db.sessions.delete(id);
    await db.reports.where("sessionId").equals(id).delete();
  });
}

export async function listReports(): Promise<InterviewReport[]> {
  return db.reports.orderBy("generatedAt").reverse().toArray();
}

export async function getReportBySessionId(
  sessionId: string,
): Promise<InterviewReport | undefined> {
  return db.reports.where("sessionId").equals(sessionId).first();
}

export async function saveReport(report: InterviewReport): Promise<void> {
  await db.reports.put(report);
}

export async function exportLocalBackupWithoutSecrets(): Promise<{
  exportedAt: string;
  preferences: AppPreferences;
  providerConfigs: Array<Omit<ProviderConfig, "apiKey"> & { apiKeyRedacted: boolean }>;
  candidateProfiles: CandidateProfile[];
  sessions: InterviewSessionState[];
  reports: InterviewReport[];
}> {
  const [preferences, configs, candidateProfiles, sessions, reports] = await Promise.all([
    getPreferences(),
    listProviderConfigs(),
    listCandidateProfiles(),
    listSessions(),
    listReports(),
  ]);

  return {
    exportedAt: new Date().toISOString(),
    preferences,
    providerConfigs: configs.map((config) => {
      const { apiKey, ...rest } = config;
      return {
        ...rest,
        apiKeyRedacted: Boolean(apiKey),
      };
    }),
    candidateProfiles,
    sessions,
    reports,
  };
}

export async function clearAllLocalData(): Promise<void> {
  await db.transaction(
    "rw",
    [db.providerConfigs, db.preferences, db.candidateProfiles, db.sessions, db.reports],
    async () => {
      await Promise.all([
        db.providerConfigs.clear(),
        db.preferences.clear(),
        db.candidateProfiles.clear(),
        db.sessions.clear(),
        db.reports.clear(),
      ]);
    },
  );
}
