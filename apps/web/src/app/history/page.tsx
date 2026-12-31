"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ExternalLink,
  History,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { WorkspacePage } from "@/components/layout/workspace-page";
import { Alert } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/badge";
import { ScoreOverview, WorkspaceLayout } from "@/components/workspace/score-overview";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { answerCount, formatRelativeDate, SESSION_STATUS_LABELS } from "@/lib/utils";
import { useAppStore } from "@/stores/app-store";

export default function HistoryPage() {
  const { sessions, reports, preferences, removeSession } = useAppStore();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const reportBySession = new Map(reports.map((r) => [r.sessionId, r]));

  const filteredSessions = sessions.filter((s) => {
    const matchesSearch = s.title.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === "all" || s.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const avgScore =
    reports.length > 0
      ? Math.round(reports.reduce((acc, r) => acc + r.overallScore, 0) / reports.length)
      : null;

  return (
    <WorkspacePage
      title="Interview History"
      subtitle="Review saved sessions and track your scores over time."
      actions={
        <Link
          href="/interview/new"
          className={buttonVariants()}
        >
          New Interview
        </Link>
      }
    >
      <WorkspaceLayout current="/history">
      <div className="space-y-6">
        <ScoreOverview reports={reports} />
        {!preferences.saveHistory && (
          <Alert variant="warning">
            History saving is currently disabled in{" "}
            <Link href="/settings" className="font-medium underline">
              Application Settings
            </Link>
            . New completed interviews will not be retained in long-term history.
          </Alert>
        )}

        {/* Progress Overview */}
        <dl className="grid grid-cols-3 divide-x divide-slate-200 rounded-2xl border border-slate-200 bg-white py-4 sm:py-5">
          {[
            ["Interviews", String(sessions.length), `${sessions.filter((s) => s.status === "completed").length} completed`],
            ["Average score", avgScore !== null ? `${avgScore}/100` : "—", `${reports.length} ${reports.length === 1 ? "report" : "reports"}`],
            ["Latest result", reports[0]?.hiringRecommendation ?? "—", reports[0]?.roleTitle ?? "No reports yet"],
          ].map(([label, value, detail]) => (
            <div key={label} className="flex min-w-0 flex-col px-3 sm:px-6">
              <dt className="text-xs text-slate-600 sm:text-sm">{label}</dt>
              <dd className="mt-1 text-lg leading-tight font-semibold break-words text-slate-950 tabular-nums sm:text-2xl">{value}</dd>
              <dd className="mt-1 line-clamp-2 text-xs text-slate-600">{detail}</dd>
            </div>
          ))}
        </dl>

        {/* Filters & Sessions */}
        <Card>
          <CardHeader>
            <CardTitle>Saved Sessions ({filteredSessions.length})</CardTitle>
            <CardDescription>
              Your interviews are saved only in this browser.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row">
              <Input
                aria-label="Filter sessions by role or title"
                placeholder="Filter by role or title..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <Select
                className="sm:w-48"
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="all">All Statuses</option>
                <option value="ready">Ready</option>
                <option value="completed">Completed</option>
                <option value="in_progress">In Progress</option>
                <option value="paused">Paused</option>
                <option value="error_recoverable">Interrupted</option>
              </Select>
            </div>

            {filteredSessions.length === 0 ? (
              <div className="grid justify-items-center gap-2 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center">
                <span className="grid size-10 place-items-center rounded-xl bg-white text-brand">
                  <History className="size-5" aria-hidden="true" />
                </span>
                <p className="text-sm font-medium text-slate-700">
                  {sessions.length ? "No sessions match these filters." : "No interviews saved yet."}
                </p>
                {sessions.length === 0 && (
                  <Link href="/interview/new" className="rounded-sm py-1 text-sm font-semibold text-brand hover:underline">
                    Start a practice interview
                  </Link>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {filteredSessions.map((session) => {
                  const rep = reportBySession.get(session.id);
                  return (
                    <div
                      key={session.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-900">{session.title}</span>
                          <Badge
                            variant={
                              session.status === "completed"
                                ? "success"
                                : session.status === "error_recoverable"
                                  ? "destructive"
                                  : "warning"
                            }
                          >
                            {SESSION_STATUS_LABELS[session.status]}
                          </Badge>
                          {rep && (
                            <Badge variant="primary">
                              Score: {rep.overallScore}/100 ({rep.hiringRecommendation})
                            </Badge>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          {answerCount(session)} · Updated{" "}
                          {formatRelativeDate(session.updatedAt)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {session.status !== "completed" && (
                          <Link
                            href={`/interview/${session.id}`}
                            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-brand px-3 text-xs font-medium text-white hover:bg-brand/90"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Resume
                          </Link>
                        )}
                        {session.status === "completed" && (
                          <Link
                            href={`/report/${session.id}`}
                            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            {rep ? "View Report" : "Generate Report"}
                          </Link>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Delete ${session.title}`}
                          onClick={() => {
                            if (window.confirm(`Delete "${session.title}" and its report? This cannot be undone.`)) void removeSession(session.id);
                          }}
                        >
                          <Trash2 className="h-4 w-4 text-red-600" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
      </WorkspaceLayout>
    </WorkspacePage>
  );
}
