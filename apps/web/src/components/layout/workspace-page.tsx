"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { ArrowRight, RotateCcw } from "lucide-react";
import { QuillMascot } from "@/components/QuillMascot";
import { buttonVariants } from "@/components/ui/button";
import { answerCount, cn } from "@/lib/utils";
import { useAppStore } from "@/stores/app-store";

export function WorkspacePage({
  children, title, subtitle, back, actions, guidance,
}: {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  back?: React.ReactNode;
  actions?: React.ReactNode;
  guidance?: string;
}) {
  const pathname = usePathname() ?? "/";
  const { hydrated, hydrate, sessions, refreshHealth } = useAppStore();

  useEffect(() => {
    if (!hydrated) void hydrate();
  }, [hydrated, hydrate]);
  useEffect(() => { void refreshHealth(); }, [refreshHealth]);

  const recoverableSession = sessions.find(
    (session) => session.status === "in_progress" || session.status === "paused" || session.status === "error_recoverable",
  );

  return (
    <>
      <title>{title ? `${title} | Mocklith` : "Mocklith"}</title>
      <main id="main-content" tabIndex={-1} inert={!hydrated} className="editorial-container min-w-0 pt-7 pb-12 sm:pt-10 sm:pb-16 print:max-w-none print:p-0">
        {(title || actions) && (
          <header className="mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 sm:mb-9">
            <div className="min-w-0">
              {back}
              {title && <h1 className="display-title text-4xl sm:text-5xl">{title}</h1>}
              {subtitle && <p className="mt-2 max-w-2xl text-[.9375rem] leading-relaxed text-body">{subtitle}</p>}
            </div>
            {actions && <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div>}
          </header>
        )}
        {recoverableSession && pathname !== "/dashboard" && pathname !== `/interview/${recoverableSession.id}` && (
          <div className="mb-6 flex items-center justify-between gap-3 rounded-2xl border border-edge bg-sage py-2 pr-2 pl-3 sm:pl-4">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <RotateCcw className="size-4 shrink-0 text-brand" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-brand">Unfinished interview</p>
                <p className="truncate text-xs text-body">{recoverableSession.title} · {answerCount(recoverableSession)}</p>
              </div>
            </div>
            <Link href={`/interview/${recoverableSession.id}`} className={cn(buttonVariants({ variant: "ghost" }), "shrink-0 px-2 sm:px-3")}>
              Resume <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        )}
        {guidance && <QuillMascot message={guidance} className="mb-6 [--quill-width:3.5rem] print:hidden" />}
        {children}
      </main>
    </>
  );
}
