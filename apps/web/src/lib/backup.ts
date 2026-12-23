import type { Table } from "dexie";
import { db, getPreferences } from "@/lib/db/dexie";

type Row = Record<string, unknown>;
const NOT_A_BACKUP = "This file is not a Mocklith backup, or it is damaged. Nothing was changed.";

const isRow = (value: unknown): value is Row => typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown) => typeof value === "string";
const isWebLink = (value: unknown) => typeof value === "string" && URL.canParse(value) && /^https?:$/.test(new URL(value).protocol);

/** The parts a page cannot do without. A row that lacks one would break the page that shows it. */
const CHECKS: Record<string, (row: Row) => boolean> = {
  providerConfigs: (row) => isText(row.name) && isText(row.selectedModel) && isWebLink(row.baseUrl),
  candidateProfiles: (row) => isText(row.updatedAt),
  sessions: (row) => [row.title, row.status, row.updatedAt].every(isText) && isRow(row.jdAnalysis)
    && Array.isArray(row.turns) && Array.isArray(row.competencyCoverage) && Array.isArray(row.modelHistory),
  reports: (row) => isText(row.sessionId) && isText(row.generatedAt) && isText(row.hiringRecommendation)
    && [row.competencyScores, row.strengths, row.weaknesses, row.knowledgeGaps, row.recommendations, row.questionEvaluations].every(Array.isArray),
  jobApplications: (row) => isText(row.updatedAt) && isRow(row.job) && isText(row.job.title)
    && isWebLink(row.job.jobUrl) && isWebLink(row.job.applyUrl),
  documents: (row) => (row.kind === "resume" || row.kind === "jd") && isText(row.title) && isText(row.text) && isText(row.updatedAt),
};

/** Read a backup file and check it all before anything is saved. */
export function parseBackup(text: string): Record<string, Row[]> & { preferences?: Row[] } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(NOT_A_BACKUP);
  }
  if (!isRow(data) || !isText(data.exportedAt)) throw new Error(NOT_A_BACKUP);
  const tables: Record<string, Row[]> = {};
  for (const [name, check] of Object.entries(CHECKS)) {
    const rows = data[name] ?? [];
    if (!Array.isArray(rows) || !rows.every((row) => isRow(row) && isText(row.id) && check(row))) throw new Error(NOT_A_BACKUP);
    tables[name] = rows;
  }
  if (isRow(data.preferences)) tables.preferences = [data.preferences];
  return tables;
}

/** Add what is missing here. Nothing already in this browser is replaced. */
export async function importLocalBackup(text: string): Promise<{ added: number; keysNeeded: boolean }> {
  const tables = parseBackup(text);
  const current = await getPreferences();
  const hasDefault = (await db.providerConfigs.toArray()).some((config) => config.isDefault);
  let added = 0;
  let keysNeeded = false;
  const names = Object.keys(CHECKS);
  await db.transaction("rw", [...names, "preferences"], async () => {
    for (const name of names) {
      const table: Table<Row, string> = db.table(name);
      const known = new Set(await table.toCollection().primaryKeys());
      const missing = tables[name].filter((row) => !known.has(String(row.id))).map((row) => {
        if (name !== "providerConfigs") return row;
        const { apiKeyRedacted, ...config } = row;
        keysNeeded ||= Boolean(apiKeyRedacted);
        return { ...config, apiKey: undefined, lastTestStatus: undefined, lastTestMessage: undefined, enabled: Boolean(config.enabled) && !apiKeyRedacted, isDefault: Boolean(config.isDefault) && !hasDefault };
      });
      await table.bulkAdd(missing);
      added += missing.length;
    }
    // Coach progress lives in the preferences, so a backup's only fill an unused browser.
    const [preferences] = tables.preferences ?? [];
    if (preferences?.coach && !current.coach) {
      await db.table("preferences").put({ ...current, ...preferences, id: current.id });
      added += 1;
    }
  });
  return { added, keysNeeded };
}
