"use client";

import Link from "next/link";
import { liveQuery } from "dexie";
import { useEffect, useState } from "react";
import { ArrowRight, BriefcaseBusiness, FileText, MessagesSquare } from "lucide-react";
import { db } from "@/lib/db/dexie";
import type { InterviewReport } from "@/types/mocklith";

const steps = [
  { label: "Find a role", href: "/jobs", icon: BriefcaseBusiness },
  { label: "Check a resume", href: "/resume-review", icon: FileText },
  { label: "Mock interview", href: "/practice", icon: MessagesSquare },
];

export function CareerOverview({ reports }: { reports: InterviewReport[] }) {
  const [counts, setCounts] = useState<number[]>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const sub = liveQuery(async () => {
      const rows = await db.jobApplications.toArray();
      const applied = rows.filter(item => item.status !== "saved");
      return [rows.length - applied.length, applied.length,
        applied.filter(item => item.reachedInterview || item.status === "interview").length];
    }).subscribe({ next: setCounts, error: () => setFailed(true) });
    return () => sub.unsubscribe();
  }, []);
  const latest = [...reports].sort((a,b) => b.generatedAt.localeCompare(a.generatedAt))[0];
  const focus = latest?.recommendations[0] || latest?.knowledgeGaps[0];
  return (
    <section aria-labelledby="career-heading" className="editorial-panel overflow-hidden">
      <div className="bg-sage p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="career-heading" className="display-title text-2xl sm:text-3xl">Your job search</h2>
          <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-brand">Free early access</span>
        </div>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-body">Save a role, check your resume against it and rehearse the interview with Quill.</p>
        <div className="mt-5 grid gap-2 sm:grid-cols-3">
          {steps.map(({label, href, icon: Icon}) => (
            <Link key={href} href={href} className="flex items-center gap-2 rounded-xl border border-edge border-b-4 bg-white px-3 py-3 text-sm font-bold text-brand hover:border-brand/40 active:translate-y-0.5">
              <Icon className="size-5 shrink-0" aria-hidden /> {label}
              <ArrowRight className="ml-auto size-4 shrink-0" aria-hidden />
            </Link>
          ))}
        </div>
      </div>
      <div className="p-5 sm:px-7">
        {failed ? <p role="alert">Could not read saved roles in this browser.</p> : (
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {["Saved roles", "Applications", "Interviews reached", "Mock reports"].map((name,i) => (
              <div key={name} className="flex flex-col-reverse">
                <dt className="text-sm text-body">{name}</dt>
                <dd className="text-2xl font-bold tabular-nums text-brand">{i === 3 ? reports.length : counts?.[i] ?? "…"}</dd>
              </div>
            ))}
          </dl>
        )}
        <Link href="/jobs?view=saved" className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-brand hover:underline">
          Manage saved roles and outcomes <ArrowRight className="size-4" aria-hidden />
        </Link>
        {focus && <div className="mt-4 rounded-xl bg-sand p-4 text-sm">
          <h3 className="font-bold">Next practice · {latest.roleTitle}</h3>
          <p className="my-2 break-words text-body">{focus}</p>
          <Link className="font-bold text-brand underline" href={`/report/${latest.sessionId}`}>Open your feedback</Link>
        </div>}
      </div>
    </section>
  );
}
