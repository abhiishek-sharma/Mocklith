import Dexie, { type Table } from "dexie";
import type { JobFitProfile } from "@/lib/job-fit";
import type { JobApplication, JobSearchFilters } from "@/lib/job-search";
import { newId } from "@/lib/utils";
import type {
  AppPreferences,
  CandidateProfile,
  InterviewDraft,
  InterviewReport,
  InterviewSessionState,
  ProviderConfig,
} from "@/types/mocklith";

export type DocumentKind = "resume" | "jd";

export interface SavedDocument {
  id: string;
  kind: DocumentKind;
  title: string;
  text: string;
  sourceType: InterviewSessionState["jdSourceType"];
  file?: File;
  updatedAt: string;
}

export class MocklithDatabase extends Dexie {
  providerConfigs!: Table<ProviderConfig, string>;
  preferences!: Table<AppPreferences, string>;
  candidateProfiles!: Table<CandidateProfile, string>;
  sessions!: Table<InterviewSessionState, string>;
  reports!: Table<InterviewReport, string>;
  jobSearch!: Table<
    | { id: "filters"; filters: JobSearchFilters }
    | { id: "resume"; file: File; matchProfile?: JobFitProfile; evidence?: string[]; originalText?: string }
    | { id: "portalKey"; key: string }
    | { id: "autoApply"; attempts: Record<string, string> },
    "filters" | "resume" | "autoApply" | "portalKey"
  >;
  jobApplications!: Table<JobApplication, string>;
  documents!: Table<SavedDocument, string>;

  constructor() {
    super("mocklith_local_db");
    this.version(1).stores({
      providerConfigs: "id, providerId, isDefault, enabled, updatedAt",
      preferences: "id",
      candidateProfiles: "id, updatedAt",
      sessions: "id, status, updatedAt, completedAt",
      reports: "id, sessionId, generatedAt",
    });
    this.version(2).stores({ jobSearch: "id", jobApplications: "id, updatedAt" });
    this.version(3).stores({ documents: "id, kind" }).upgrade(async (transaction) => {
      const sessions = await transaction.table<InterviewSessionState>("sessions").orderBy("updatedAt").reverse().toArray();
      const seen = new Set<string>();
      const documents: SavedDocument[] = [];
      for (const session of sessions) {
        const text = session.jdRawText?.trim();
        if (!text || session.jdAnalysis?.source === "resume" || seen.has(text)) continue;
        seen.add(text);
        documents.push({
          id: `session-jd-${session.id}`,
          kind: "jd",
          title: session.jdAnalysis?.jobTitle || session.title,
          text,
          sourceType: session.jdSourceType,
          updatedAt: session.updatedAt,
        });
      }
      await transaction.table<SavedDocument>("documents").bulkPut(documents);
    });
  }
}

export const db = new MocklithDatabase();

type DocumentInput = Omit<SavedDocument, "id" | "updatedAt" | "title"> & { title?: string };

export async function saveDocument(input: DocumentInput) {
  try {
    return await putDocument(input);
  } catch (cause) {
    // A private window in Safari stores text but no files. The text is what matters most.
    if (!input.file) throw cause;
    const title = input.title ?? input.file.name.replace(/\.[^.]+$/, "");
    return putDocument({ ...input, title, file: undefined });
  }
}

async function putDocument(input: DocumentInput) {
  const text = input.text.trim();
  if (!text || text.length > 50000) throw new Error("Enter up to 50,000 characters of text to save.");
  return db.transaction("rw", db.documents, async () => {
    const existing = await db.documents.where("kind").equals(input.kind).filter((item) => item.text === text).first();
    const fileTitle = input.file?.name.replace(/\.[^.]+$/, "");
    const firstLine = text.split("\n")[0];
    const document: SavedDocument = {
      ...input,
      id: existing?.id ?? newId(),
      title: (input.title?.trim() || existing?.title || fileTitle || firstLine).slice(0, 100),
      text,
      file: input.file ?? existing?.file,
      sourceType: input.sourceType === "text" ? existing?.sourceType ?? "text" : input.sourceType,
      updatedAt: new Date().toISOString(),
    };
    await db.documents.put(document);
    return document;
  });
}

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
  jobApplications: JobApplication[];
  documents: Array<Omit<SavedDocument, "file"> & { filename?: string }>;
  jobFilters?: JobSearchFilters;
}> {
  const [preferences, configs, candidateProfiles, sessions, reports, jobApplications, jobSettings, documents] = await Promise.all([
    getPreferences(),
    listProviderConfigs(),
    listCandidateProfiles(),
    listSessions(),
    listReports(),
    db.jobApplications.toArray(),
    db.jobSearch.get("filters"),
    db.documents.toArray(),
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
    jobApplications,
    documents: documents.map(({ file, ...document }) => ({ ...document, filename: file?.name })),
    jobFilters: jobSettings?.id === "filters" ? jobSettings.filters : undefined,
  };
}

export async function clearAllLocalData(): Promise<void> {
  await db.transaction(
    "rw",
    [db.providerConfigs, db.preferences, db.candidateProfiles, db.sessions, db.reports, db.jobSearch, db.jobApplications, db.documents],
    async () => {
      await Promise.all([
        db.providerConfigs.clear(),
        db.preferences.clear(),
        db.candidateProfiles.clear(),
        db.sessions.clear(),
        db.reports.clear(),
        db.jobSearch.clear(),
        db.jobApplications.clear(),
        db.documents.clear(),
      ]);
    },
  );
}
