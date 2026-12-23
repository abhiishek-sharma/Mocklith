"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  Activity,
  ArrowRight,
  BookOpen,
  BriefcaseBusiness,
  Cpu,
  FileText,
  History,
  LayoutDashboard,
  Menu,
  PlayCircle,
  RotateCcw,
  Settings,
  Shield,
  X,
} from "lucide-react";
import { BrandLink } from "@/components/layout/brand-link";
import { Button } from "@/components/ui/button";
import { answerCount, cn } from "@/lib/utils";
import { useAppStore } from "@/stores/app-store";

const NAV_GROUPS = [
  [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/interview/new", label: "New Interview", icon: PlayCircle },
    { href: "/learn", label: "Learn", icon: BookOpen },
    { href: "/resume", label: "Resume Review", icon: FileText },
    { href: "/jobs", label: "Job Dashboard", icon: BriefcaseBusiness },
    { href: "/history", label: "History", icon: History },
  ],
  [
    { href: "/settings/providers", label: "AI Providers", icon: Cpu },
    { href: "/settings", label: "Settings", icon: Settings },
    { href: "/admin", label: "Admin", icon: Shield },
  ],
];

export function AppShell({
  children,
  title,
  subtitle,
  back,
  actions,
}: {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  /** A link to the page above this one, shown over the title. */
  back?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  const pathname = usePathname();
  const mobileMenu = useRef<HTMLDialogElement>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { hydrated, hydrate, providerConfigs, sessions, apiHealth, refreshHealth } = useAppStore();

  useEffect(() => {
    if (!hydrated) void hydrate();
    void refreshHealth();
  }, [hydrated, hydrate, refreshHealth]);

  useEffect(() => {
    const desktop = window.matchMedia?.("(min-width: 1024px)");
    if (!desktop) return;
    function closeOnDesktop(event: MediaQueryListEvent) {
      if (event.matches) mobileMenu.current?.close();
    }
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  const activeProvider =
    providerConfigs.find((c) => c.enabled && c.isDefault) ??
    providerConfigs.find((c) => c.enabled);
  const recoverableSession = sessions.find(
    (s) => s.status === "in_progress" || s.status === "paused" || s.status === "error_recoverable",
  );

  function sidebar(onNavigate?: () => void) {
    return (
      <div className="flex min-h-full flex-col px-4 py-6">
        <div className="flex items-center justify-between gap-2 px-2">
          <BrandLink onClick={onNavigate} />
          {onNavigate && (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Close navigation menu"
              onClick={onNavigate}
            >
              <X className="size-5" />
            </Button>
          )}
        </div>
        <nav className="mt-6 flex-1" aria-label="Primary navigation">
          {NAV_GROUPS.map((items, index) => (
            <ul key={items[0].href} className={cn("space-y-0.5", index > 0 && "mt-4 border-t border-slate-200 pt-4")}>
              {items.map(({ href, label, icon: Icon }) => {
                const active = pathname === href || (href === "/learn" && pathname.startsWith("/learn/"));
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex min-h-10 items-center gap-3 rounded-sm border-l-2 px-3 py-2 text-sm font-medium transition-colors",
                        active
                          ? "border-brand bg-white text-slate-950"
                          : "border-transparent text-slate-600 hover:bg-white/70 hover:text-slate-950",
                      )}
                    >
                      <Icon className={cn("size-4 shrink-0", active ? "text-brand" : "text-slate-500")} aria-hidden="true" />
                      {label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          ))}
        </nav>

        <div className="mt-8 space-y-3 border-t border-slate-200 pt-4">
          <Link
            href="/settings/providers"
            onClick={onNavigate}
            className="block rounded-sm px-1 text-xs text-slate-600 hover:text-slate-950"
          >
            <span className="font-medium">AI provider</span>
            <span className="mt-0.5 block truncate text-slate-700">
              {activeProvider ? `${activeProvider.name} · ${activeProvider.selectedModel}` : "Connect a model"}
            </span>
          </Link>
          <div className="flex items-center justify-between gap-2 px-1 text-xs text-slate-600">
            <span className="flex items-center gap-1.5">
              <Activity className="size-3.5" /> Backend API
            </span>
            <span className={apiHealth?.status === "ok" ? "text-emerald-700" : "text-amber-800"}>
              {apiHealth?.status === "ok" ? "Online" : "Offline"}
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen text-slate-900">
      <a
        href="#main-content"
        className="sr-only z-50 rounded-lg bg-white px-4 py-2 text-sm font-medium focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-2.5 lg:hidden">
        <BrandLink />
        <Button
          variant="outline"
          size="icon"
          aria-label="Open navigation menu"
          aria-controls="mobile-navigation"
          aria-expanded={mobileOpen}
          onClick={() => {
            mobileMenu.current?.showModal();
            setMobileOpen(true);
          }}
        >
          <Menu className="size-5" />
        </Button>
      </header>

      <dialog
        ref={mobileMenu}
        id="mobile-navigation"
        aria-label="Navigation menu"
        className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-[min(18rem,88vw)] max-w-none overflow-y-auto bg-[#f1f0ed] p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/40"
        onClose={() => setMobileOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        {sidebar(() => mobileMenu.current?.close())}
      </dialog>

      <title>{title ? `${title} | Mocklith` : "Mocklith"}</title>
      <div className="mx-auto grid max-w-[96rem] lg:grid-cols-[14.5rem_minmax(0,1fr)]">
        <aside className="sticky top-0 hidden h-dvh overflow-y-auto border-r border-slate-200 bg-[#f1f0ed] lg:block">
          {sidebar()}
        </aside>

        {/* Before the saved data has loaded, anything typed or chosen would be lost without a word. */}
        <main id="main-content" tabIndex={-1} inert={!hydrated} className="min-w-0 px-4 py-6 sm:px-7 lg:px-9 lg:py-9">
          {(title || actions) && (
            <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 border-b border-slate-200/90 pb-5">
              <div className="min-w-0">
                {back}
                {title && <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>}
                {subtitle && <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{subtitle}</p>}
              </div>
              {actions && <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div>}
            </header>
          )}

          {recoverableSession && pathname !== "/dashboard" && !pathname.startsWith(`/interview/${recoverableSession.id}`) && (
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-300 bg-neutral-100 px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-white text-brand">
                  <RotateCcw className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-brand">Unfinished interview session</p>
                  <p className="break-words text-xs text-slate-600">
                    {recoverableSession.title} · {answerCount(recoverableSession)}
                  </p>
                </div>
              </div>
              <Link
                href={`/interview/${recoverableSession.id}`}
                className="inline-flex items-center gap-2 rounded-md px-2 py-1.5 text-sm font-semibold text-brand hover:bg-neutral-200"
              >
                Resume Session <ArrowRight className="size-4" />
              </Link>
            </div>
          )}

          {children}
        </main>
      </div>
    </div>
  );
}
