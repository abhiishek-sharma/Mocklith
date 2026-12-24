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
    { href: "/jobs", label: "Jobs", icon: BriefcaseBusiness },
    { href: "/history", label: "History", icon: History },
  ],
  [
    { href: "/settings/providers", label: "AI Providers", icon: Cpu },
    { href: "/settings", label: "Settings", icon: Settings },
    { href: "/admin", label: "Admin", icon: Shield },
  ],
];

/** The pages within thumb's reach on a phone. The rest are under More. */
const PHONE_TABS = [
  { href: "/dashboard", label: "Home", icon: LayoutDashboard },
  { href: "/interview/new", label: "Practice", icon: PlayCircle },
  { href: "/learn", label: "Learn", icon: BookOpen },
  { href: "/jobs", label: "Jobs", icon: BriefcaseBusiness },
];

const isActive = (pathname: string, href: string) => pathname === href || (href === "/learn" && pathname.startsWith("/learn/"));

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

  // An interview in progress needs the whole screen.
  const inInterview = pathname.startsWith("/interview/") && pathname !== "/interview/new";
  const openMenu = () => {
    mobileMenu.current?.showModal();
    setMobileOpen(true);
  };

  const activeProvider =
    providerConfigs.find((c) => c.enabled && c.isDefault) ??
    providerConfigs.find((c) => c.enabled);
  const recoverableSession = sessions.find(
    (s) => s.status === "in_progress" || s.status === "paused" || s.status === "error_recoverable",
  );

  function sidebar(onNavigate?: () => void) {
    // The tabs at the bottom of a phone already hold the main pages.
    const onTabs = (href: string) => !!onNavigate && !inInterview && PHONE_TABS.some((tab) => tab.href === href);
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
              {items.filter(({ href }) => !onTabs(href)).map(({ href, label, icon: Icon }) => {
                const active = isActive(pathname, href);
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex min-h-12 items-center gap-3 rounded-sm border-l-2 px-3 py-2 text-base font-medium transition-colors lg:min-h-10 lg:text-sm",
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
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 lg:hidden print:hidden">
        <BrandLink className="[&_img]:size-8" />
        {inInterview && (
          <Button variant="ghost" className="-mr-2 size-11 p-0" aria-label="Open menu" aria-controls="mobile-navigation" aria-expanded={mobileOpen} onClick={openMenu}>
            <Menu className="size-5" />
          </Button>
        )}
      </header>
      {!inInterview && (
        <nav aria-label="Main pages" className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden">
          <ul className="mx-auto grid max-w-lg grid-cols-5">
            {PHONE_TABS.map(({ href, label, icon: Icon }) => {
              const active = isActive(pathname, href);
              return (
                <li key={href}>
                  <Link href={href} aria-current={active ? "page" : undefined}
                    className={cn("flex h-15 flex-col items-center justify-center gap-1 text-xs", active ? "font-semibold text-brand" : "font-medium text-slate-600")}>
                    <Icon className="size-5.5" strokeWidth={active ? 2.25 : 1.75} aria-hidden="true" /> {label}
                  </Link>
                </li>
              );
            })}
            <li>
              <button type="button" aria-controls="mobile-navigation" aria-expanded={mobileOpen} onClick={openMenu}
                className="flex h-15 w-full cursor-pointer flex-col items-center justify-center gap-1 text-xs font-medium text-slate-600">
                <Menu className="size-5.5" strokeWidth={1.75} aria-hidden="true" /> More
              </button>
            </li>
          </ul>
        </nav>
      )}

      <dialog
        ref={mobileMenu}
        id="mobile-navigation"
        aria-label="Navigation menu"
        className="fixed inset-x-0 top-auto bottom-0 m-0 mx-auto max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-[#f7f6f3] p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/40"
        onClose={() => setMobileOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        {sidebar(() => mobileMenu.current?.close())}
      </dialog>

      <title>{title ? `${title} | Mocklith` : "Mocklith"}</title>
      <div className="mx-auto grid max-w-[96rem] lg:grid-cols-[14.5rem_minmax(0,1fr)] print:block">
        <aside className="sticky top-0 hidden h-dvh overflow-y-auto border-r border-slate-200 bg-[#f1f0ed] lg:block print:hidden">
          {sidebar()}
        </aside>

        {/* Before the saved data has loaded, anything typed or chosen would be lost without a word. */}
        <main id="main-content" tabIndex={-1} inert={!hydrated} className={cn("min-w-0 px-4 pt-5 sm:px-7 lg:px-9 lg:py-9", inInterview ? "pb-6" : "pb-24")}>
          {(title || actions) && (
            <header className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 lg:mb-6 lg:border-b lg:border-slate-200/90 lg:pb-5">
              <div className="min-w-0">
                {back}
                {title && <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>}
                {subtitle && <p className="mt-1 text-[0.9375rem] leading-relaxed text-slate-600 lg:mt-1.5 lg:text-sm">{subtitle}</p>}
              </div>
              {actions && <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div>}
            </header>
          )}

          {recoverableSession && pathname !== "/dashboard" && !pathname.startsWith(`/interview/${recoverableSession.id}`) && (
            <div className="mb-5 flex items-center justify-between gap-3 rounded-2xl border border-neutral-300 bg-neutral-100 py-2 pr-2 pl-4 sm:mb-6 sm:py-3">
              <div className="flex min-w-0 items-center gap-3">
                <RotateCcw className="size-4 shrink-0 text-brand" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-brand">Unfinished interview<span className="max-sm:hidden"> session</span></p>
                  <p className="truncate text-xs text-slate-600">
                    {recoverableSession.title} · {answerCount(recoverableSession)}
                  </p>
                </div>
              </div>
              <Link
                href={`/interview/${recoverableSession.id}`}
                className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-brand hover:bg-neutral-200 sm:min-h-10"
              >
                Resume<span className="max-sm:hidden"> Session</span> <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
          )}

          {children}
        </main>
      </div>
    </div>
  );
}
