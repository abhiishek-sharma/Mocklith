"use client";

import Link from "next/link";
import { ArrowRight, Check, Trash2 } from "lucide-react";
import { CareerOverview } from "@/components/workspace/career-overview";
import { ScoreOverview, WorkspaceLayout } from "@/components/workspace/score-overview";
import { WorkspacePage } from "@/components/layout/workspace-page";
import { Button, buttonVariants } from "@/components/ui/button";
import { formatRelativeDate, SESSION_STATUS_LABELS } from "@/lib/utils";
import { useAppStore } from "@/stores/app-store";

export default function DashboardPage() {
  const {
    hydrated,
    providerConfigs,
    sessions,
    reports,
    preferences,
    updatePreferences,
    removeSession,
  } = useAppStore();

  const activeProvider =
    providerConfigs.find((config) => config.enabled && config.isDefault) ??
    providerConfigs.find((config) => config.enabled);
  const ordered = [...sessions].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  const recoverable = ordered.filter(({ status }) =>
    status === "in_progress" || status === "paused" || status === "error_recoverable"
  );
  const recent = ordered
    .filter(({ status }) => status === "completed" || status === "ready" || status === "draft")
    .slice(0, 5);
  const sessionsWithReports = new Set(reports.map(({ sessionId }) => sessionId));
  const needsProviderTest = activeProvider && activeProvider.lastTestStatus !== "ok";
  const learned = Object.values(preferences.coach?.marks ?? {}).filter((mark) => mark.status === "done").length;
  const nextPractice = learned
    ? `You finished ${learned} ${learned === 1 ? "lesson or problem" : "lessons and problems"}. Continue where you stopped.`
    : "Choose a learning path and practice with short lessons and coding problems.";

  return (
    <WorkspacePage
      title="Dashboard"
    >
      {!hydrated ? (
        <p role="status" className="py-4 text-sm text-slate-600">Loading your interviews…</p>
      ) : (
        <WorkspaceLayout current="/dashboard">
        <div className="space-y-6 sm:space-y-8">
          <CareerOverview reports={reports} />
          {reports.length > 0 && <ScoreOverview reports={reports} />}

          {recoverable.length > 0 && (
            <section aria-labelledby="resume-sessions">
              <h2 id="resume-sessions" className="mb-3 text-lg font-semibold tracking-tight">Resume Interrupted Sessions</h2>
              <ul className="divide-y divide-slate-200 border-y border-slate-200">
                {recoverable.map((session) => (
                  <li key={session.id} className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 py-3">
                    <div className="min-w-0 flex-1 basis-44">
                      <p className="break-words text-sm font-semibold">{session.title}</p>
                      <p className="mt-1 text-xs text-slate-600">
                        {SESSION_STATUS_LABELS[session.status]} · Saved {formatRelativeDate(session.updatedAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Link
                        href={`/interview/${session.id}`}
                        className={buttonVariants({ variant: "outline", size: "sm" })}
                      >
                        Resume
                      </Link>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete ${session.title}`}
                        onClick={() => {
                          if (window.confirm(`Delete "${session.title}"? This cannot be undone.`)) void removeSession(session.id);
                        }}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="grid items-start gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-5">
            <section aria-labelledby="next-practice" className="flex flex-col items-start gap-4 rounded-xl border bg-white p-5 sm:p-6">
              <div className="min-w-0">
                <h2 id="next-practice" className="text-lg font-semibold">Next practice</h2>
                <p className="mt-1 text-sm text-slate-600">{nextPractice}</p>
              </div>
              <Link href="/learn" className={buttonVariants({ variant: "outline", size: "sm" })}>
                Open Learn <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </section>

            <section aria-labelledby="recent-interviews" className="min-w-0 rounded-xl border bg-white p-5 sm:p-6">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 id="recent-interviews" className="text-lg font-semibold tracking-tight">Recent Interviews</h2>
                <Link href="/history" className="inline-flex items-center gap-2 rounded-sm py-1 text-sm font-medium text-brand hover:underline">
                  View history <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </div>
              {recent.length === 0 ? (
                <p className="border-t py-4 text-sm text-slate-600">
                  {preferences.saveHistory ? "No recent interviews." : "Interview history is turned off."}
                </p>
              ) : (
                <ul className="divide-y border-t">
                  {recent.map((session) => {
                    const completed = session.status === "completed";
                    const hasReport = sessionsWithReports.has(session.id);
                    return (
                      <li key={session.id}>
                        <Link
                          href={`/${completed ? "report" : "interview"}/${session.id}`}
                          className="flex min-w-0 items-center justify-between gap-4 rounded-md py-3 hover:bg-[var(--muted)]"
                        >
                          <div className="min-w-0">
                            <p className="break-words text-sm font-semibold">{session.title}</p>
                            <p className="mt-1 text-xs text-slate-600">
                              {SESSION_STATUS_LABELS[session.status]} · {formatRelativeDate(session.updatedAt)}
                            </p>
                          </div>
                          <span className="shrink-0 text-right text-sm font-medium text-brand">
                            {hasReport ? "View report" : completed ? "Generate report" : "Open session"}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>

          {!preferences.onboardingDismissed && activeProvider && (needsProviderTest || !sessions.length) && (
            <section className="border-t border-slate-200 pt-5" aria-labelledby="getting-started">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="getting-started" className="text-sm font-semibold">Finish setup</h2>
                <Button variant="ghost" size="sm" onClick={() => void updatePreferences({ onboardingDismissed: true })}>
                  Dismiss
                </Button>
              </div>
              <ul className="mt-2 space-y-2 text-sm text-slate-600">
                <li className="flex items-center gap-2">
                  <Check className="size-4 text-emerald-700" aria-hidden="true" /> {activeProvider.name} connected
                </li>
                {needsProviderTest && (
                  <li>
                    <Link href="/settings/providers" className="rounded-sm text-brand underline underline-offset-4">
                      Test the model connection
                    </Link>
                  </li>
                )}
                {!sessions.length && (
                  <li>
                    <Link href="/interview/new" className="rounded-sm text-brand underline underline-offset-4">
                      Set up your first interview
                    </Link>
                  </li>
                )}
              </ul>
            </section>
          )}
        </div>
        </WorkspaceLayout>
      )}
    </WorkspacePage>
  );
}
