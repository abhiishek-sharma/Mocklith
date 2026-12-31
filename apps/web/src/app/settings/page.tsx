"use client";

import { useState } from "react";
import { Download, HardDrive, Settings2, ShieldCheck, Trash2, Upload } from "lucide-react";
import { WorkspacePage } from "@/components/layout/workspace-page";
import { Alert, Switch } from "@/components/ui/feedback";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { importLocalBackup } from "@/lib/backup";
import { exportLocalBackupWithoutSecrets } from "@/lib/db/dexie";
import { fetchJobWatch } from "@/lib/job-watch-client";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/stores/app-store";
import type { CodingLanguage, InterviewIntensity, InterviewType } from "@/types/mocklith";

export default function SettingsPage() {
  const { preferences, updatePreferences, clearAllData, hydrate } = useAppStore();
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
    setNotice("Exported your backup. API keys are left out.");
  }

  async function handleImportBackup(file: File) {
    setNotice(null);
    setError(null);
    try {
      const { added, keysNeeded } = await importLocalBackup(await file.text());
      await hydrate();
      setNotice(
        `${added === 0 ? "Everything in this backup is already here." : `Added ${added} ${added === 1 ? "item" : "items"} from the backup.`}${
          keysNeeded ? " Backups hold no API keys, so add yours again under AI Providers." : ""}`,
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not import this backup.");
    }
  }

  async function handleClearAll() {
    setNotice(null);
    setError(null);
    try {
      const response = await fetchJobWatch({ method: "PUT", body: "null" });
      if (!response.ok) throw new Error("Could not turn off your job alert.");
      await clearAllData();
      sessionStorage.clear();
      setConfirmClear(false);
      setNotice("Cleared local data and turned off your job alert.");
    } catch {
      setError("Could not finish deleting your data. Try again.");
    }
  }

  return (
    <WorkspacePage guidance="Choose what Mocklith keeps in this browser and how interviews start."
      title="Application Settings"
      subtitle="Choose what is saved, set interview defaults, and back up or delete your data."
    >
      <div className="max-w-3xl space-y-6">
        {notice && <Alert variant="success">{notice}</Alert>}
        {error && <Alert variant="error">{error}</Alert>}

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><ShieldCheck className="size-4 text-brand" /> Privacy & Persistence</CardTitle>
            <CardDescription>
              Your interviews, resumes and settings are saved only in this browser.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <p className="text-sm font-medium text-slate-900">Save Interview History</p>
                <p className="text-xs text-slate-500">
                  When off, a finished interview is not kept after its report.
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
                  Share Anonymous Usage Counts
                </p>
                <p className="text-xs text-slate-500">
                  Sends counts, reply times and error types to whoever runs this copy of Mocklith.
                  Never your transcripts, resumes, answers, or keys.
                </p>
              </div>
              <Switch
                label="Share Anonymous Usage Counts"
                checked={preferences.telemetryConsent}
                onCheckedChange={(checked) =>
                  void updatePreferences({ telemetryConsent: checked })
                }
              />
            </div>

            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-900">
                  Switch AI Service if One Fails
                </p>
                <p className="text-xs text-slate-500">
                  Uses another AI service you have set up when the first one is busy or down. Your
                  interview text then goes to that service too.
                </p>
              </div>
              <Switch
                label="Switch AI Service if One Fails"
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
            <CardTitle className="flex items-center gap-2"><HardDrive className="size-4 text-brand" /> Your Data</CardTitle>
            <CardDescription>
              A backup holds your interviews, reports, saved text, job tracker and learning progress. It leaves out
              API keys and original files. Deleting removes all of it from this browser and turns off your job alert.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-3">
            <Button variant="outline" onClick={() => void handleExportBackup()}>
              <Download className="h-4 w-4" />
              Export Backup
            </Button>

            <label className={cn(buttonVariants({ variant: "outline" }), "focus-within:ring-2 focus-within:ring-brand")}>
              <Upload className="h-4 w-4" />
              Import Backup
              <input type="file" accept=".json,application/json" className="sr-only" onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void handleImportBackup(file);
              }} />
            </label>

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
      <footer className="mt-8 flex justify-center gap-4 text-sm text-body">
        <a className="hover:underline" href="https://github.com/abhiishek-sharma">Abhishek Sharma</a>
        <a className="hover:underline" href="mailto:abhisheksharmaa1404@gmail.com">Email developer</a>
      </footer>
    </WorkspacePage>
  );
}
