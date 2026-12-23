"use client";

import { useState } from "react";
import { Download, HardDrive, Settings2, ShieldCheck, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Alert, Switch } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { exportLocalBackupWithoutSecrets } from "@/lib/db/dexie";
import { useAppStore } from "@/stores/app-store";
import type { CodingLanguage, InterviewIntensity, InterviewType } from "@/types/mocklith";

export default function SettingsPage() {
  const { preferences, updatePreferences, clearAllData } = useAppStore();
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  async function handleExportBackup() {
    const data = await exportLocalBackupWithoutSecrets();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mocklith-local-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setNotice("Exported local workspace data (all API keys redacted).");
  }

  async function handleClearAll() {
    setNotice(null);
    setError(null);
    try {
      const response = await fetch("/api/jobs/watch", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: "null",
      });
      if (!response.ok) throw new Error("Could not clear the job watch.");
      await clearAllData();
      setConfirmClear(false);
      setNotice("Cleared local workspace data and stopped the background job watch.");
    } catch {
      setError("Could not finish clearing local workspace data. Try again.");
    }
  }

  return (
    <AppShell
      title="Application Settings"
      subtitle="Control local history, privacy consent, fallback behavior, and data management."
    >
      <div className="max-w-3xl space-y-6">
        {notice && <Alert variant="success">{notice}</Alert>}
        {error && <Alert variant="error">{error}</Alert>}

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><ShieldCheck className="size-4 text-brand" /> Privacy & Persistence</CardTitle>
            <CardDescription>
              Candidate data lives locally in your browser IndexedDB by default.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <p className="text-sm font-medium text-slate-900">Save Interview History</p>
                <p className="text-xs text-slate-500">
                  When disabled, completed sessions are not kept in your history archive.
                </p>
              </div>
              <Switch
                label="Save Interview History"
                checked={preferences.saveHistory}
                onCheckedChange={(checked) => void updatePreferences({ saveHistory: checked })}
              />
            </div>

            <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <p className="text-sm font-medium text-slate-900">
                  Anonymous Operational Telemetry Consent
                </p>
                <p className="text-xs text-slate-500">
                  When enabled, only aggregate counts, model latency, and error categories are sent
                  to the admin analytics endpoint — never transcripts, resumes, answers, or keys.
                </p>
              </div>
              <Switch
                label="Anonymous Operational Telemetry Consent"
                checked={preferences.telemetryConsent}
                onCheckedChange={(checked) =>
                  void updatePreferences({ telemetryConsent: checked })
                }
              />
            </div>

            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-900">
                  Allow Provider Fallback on Failure
                </p>
                <p className="text-xs text-slate-500">
                  Permits automatic failover to another enabled provider configuration only if your
                  primary provider hits rate limits or outages.
                </p>
              </div>
              <Switch
                label="Allow Provider Fallback on Failure"
                checked={preferences.allowProviderFallback}
                onCheckedChange={(checked) =>
                  void updatePreferences({ allowProviderFallback: checked })
                }
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Settings2 className="size-4 text-brand" /> Interview Defaults</CardTitle>
            <CardDescription>Pre-selected options for new interview setups.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="defType">
                Interview Style
              </label>
              <Select
                id="defType"
                value={preferences.defaultInterviewType}
                onChange={(e) =>
                  void updatePreferences({
                    defaultInterviewType: e.target.value as InterviewType,
                  })
                }
              >
                <option value="mixed">Mixed</option>
                <option value="technical">Technical</option>
                <option value="coding">Coding</option>
                <option value="system_design">System Design</option>
                <option value="behavioral">Behavioral</option>
                <option value="managerial">Managerial</option>
                <option value="hr">HR</option>
                <option value="scenario">Scenario-based</option>
                <option value="domain">Domain-specific</option>
              </Select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="defInt">
                Intensity
              </label>
              <Select
                id="defInt"
                value={preferences.defaultIntensity}
                onChange={(e) =>
                  void updatePreferences({
                    defaultIntensity: e.target.value as InterviewIntensity,
                  })
                }
              >
                <option value="standard">Standard</option>
                <option value="challenging">Challenging</option>
                <option value="intensive">Intensive</option>
              </Select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="defLang">
                Coding Language
              </label>
              <Select
                id="defLang"
                value={preferences.defaultCodingLanguage}
                onChange={(e) =>
                  void updatePreferences({
                    defaultCodingLanguage: e.target.value as CodingLanguage,
                  })
                }
              >
                <option value="python">Python</option>
                <option value="javascript">JavaScript</option>
                <option value="typescript">TypeScript</option>
                <option value="java">Java</option>
                <option value="cpp">C++</option>
                <option value="go">Go</option>
              </Select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><HardDrive className="size-4 text-brand" /> Local Data Export & Deletion</CardTitle>
            <CardDescription>
              Export profiles, sessions, reports, and application history with API keys redacted.
              Erasing local data also clears saved resumes, job descriptions, filters, and the server-side job watch.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-3">
            <Button variant="outline" onClick={() => void handleExportBackup()}>
              <Download className="h-4 w-4" />
              Export Local Data (JSON)
            </Button>

            {!confirmClear ? (
              <Button variant="destructive" onClick={() => setConfirmClear(true)}>
                <Trash2 className="h-4 w-4" />
                Delete All Local Data
              </Button>
            ) : (
              <div className="flex items-center gap-2">
                <Button variant="destructive" onClick={() => void handleClearAll()}>
                  Confirm Permanent Erase
                </Button>
                <Button variant="outline" onClick={() => setConfirmClear(false)}>
                  Cancel
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
