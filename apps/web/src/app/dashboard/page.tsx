"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BookOpen, BriefcaseBusiness, Check, FileText, Plus, Trash2 } from "lucide-react";
import figurine from "@/assets/interviewer-figurine.webp";
import { AppShell } from "@/components/layout/app-shell";
import { Button, buttonVariants } from "@/components/ui/button";
import { formatRelativeDate, SESSION_STATUS_LABELS } from "@/lib/utils";
import { useAppStore } from "@/stores/app-store";

const SHORTCUTS = [
  { href: "/learn", label: "Learn", icon: BookOpen },
  { href: "/resume", label: "Resume review", icon: FileText },
  { href: "/jobs", label: "Jobs", icon: BriefcaseBusiness },
];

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
    : "Choose a job and follow short lessons and coding problems from basic to advanced.";

  return (
    <AppShell
      title="Dashboard"
      actions={(
        <div className="hidden flex-wrap gap-2 sm:flex">
          <Link href="/jobs" className={buttonVariants({ variant: "outline" })}>
            <BriefcaseBusiness className="size-4" aria-hidden="true" /> Jobs
          </Link>
          <Link href="/resume" className={buttonVariants({ variant: "outline" })}>Review resume</Link>
          <Link href="/interview/new" className={buttonVariants({ variant: "primary" })}>
            <Plus className="size-4" aria-hidden="true" /> New Interview
          </Link>
        </div>
      )}
    >
      {!hydrated ? (
        <p role="status" className="py-4 text-sm text-slate-600">Loading your interviews…</p>
      ) : (
        <div className="space-y-6 sm:space-y-8">
          <div className="space-y-3 sm:hidden">
            <Link href="/interview/new" className="flex items-center gap-2 overflow-hidden rounded-3xl bg-brand py-0 pr-2 pl-5 text-white">
              <span className="min-w-0 flex-1 py-5">
                <span className="block text-xl leading-tight font-bold tracking-tight">Start an interview</span>
                <span className="mt-1.5 block text-sm leading-snug text-white/90">Quill asks, you answer, and you see your score.</span>
              </span>
              <Image src={figurine} alt="" width={144} height={144} unoptimized className="size-32 shrink-0 translate-y-2 object-contain" />
            </Link>
            <ul className="grid grid-cols-3 gap-2.5">
              {SHORTCUTS.map(({ href, label, icon: Icon }) => (
                <li key={href}>
                  <Link href={href} className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-2 text-center text-sm font-medium text-slate-900">
                    <Icon className="size-6 text-brand" strokeWidth={1.75} aria-hidden="true" /> {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          {!activeProvider && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-100 px-4 py-3 sm:rounded-none sm:border-l-2 sm:border-brand">
              <div>
                <p className="text-sm font-semibold">No active AI provider configured yet</p>
                <p className="mt-0.5 text-sm text-slate-600">Connect a model to generate interview questions and resume reviews.</p>
              </div>
              <Link href="/settings/providers" className="rounded-sm py-1 text-sm font-semibold text-brand hover:underline">
                Connect provider
              </Link>
            </div>
          )}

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

          <section aria-labelledby="next-practice" className="flex flex-wrap items-center justify-between gap-4 border-y border-slate-200 py-4">
            <div className="min-w-0">
              <h2 id="next-practice" className="text-lg font-semibold">Next practice</h2>
              <p className="mt-1 text-sm text-slate-600">{nextPractice}</p>
            </div>
            <Link href="/learn" className={buttonVariants({ variant: "outline", size: "sm" })}>
              Open Learn <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </section>

          <section aria-labelledby="recent-interviews">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 id="recent-interviews" className="text-lg font-semibold tracking-tight">Recent Interviews</h2>
              <Link href="/history" className="inline-flex items-center gap-2 rounded-sm py-1 text-sm font-medium text-brand hover:underline">
                View history <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
            {recent.length === 0 ? (
              <p className="border-y border-slate-200 py-5 text-sm text-slate-600">
                {preferences.saveHistory ? "No recent interviews." : "Interview history is turned off."}
              </p>
            ) : (
              <ul className="divide-y divide-slate-200 border-y border-slate-200">
                {recent.map((session) => {
                  const completed = session.status === "completed";
                  const hasReport = sessionsWithReports.has(session.id);
                  return (
                    <li key={session.id}>
                      <Link
                        href={`/${completed ? "report" : "interview"}/${session.id}`}
                        className="flex min-w-0 items-center justify-between gap-4 py-3 hover:bg-white"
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
      )}
    </AppShell>
  );
}
