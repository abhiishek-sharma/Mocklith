"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { Menu, Settings } from "lucide-react";
import { BrandLink } from "@/components/layout/brand-link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const pages = [
  { href: "/practice", label: "Practice", paths: ["/practice", "/interview"] },
  { href: "/resume-review", label: "Resume review", paths: ["/resume", "/resume-review"] },
  { href: "/learn", label: "Learn", paths: ["/learn"] },
  { href: "/jobs", label: "Jobs", paths: ["/jobs"] },
  { href: "/history", label: "History", paths: ["/history", "/report"] },
];

const settings = [
  { href: "/settings", label: "Settings" },
  { href: "/settings/providers", label: "AI providers" },
  { href: "/admin", label: "Admin" },
];

export function AppHeader() {
  const pathname = usePathname() ?? "/";
  const menu = useRef<HTMLDetailsElement>(null);
  const isUnder = (path: string) => pathname === path || pathname.startsWith(`${path}/`);
  const close = () => { if (menu.current) menu.current.open = false; };
  useEffect(close, [pathname]);

  function pageLinks() {
    return pages.map(({ href, label, paths }) => (
      <li key={href}>
        <Link href={href} onNavigate={close} aria-current={paths.some(isUnder) ? "page" : undefined}
          className="flex min-h-11 items-center rounded-full px-3 text-sm font-bold whitespace-nowrap text-ink hover:bg-sage hover:text-brand aria-[current=page]:bg-pill aria-[current=page]:text-brand">
          {label}
        </Link>
      </li>
    ));
  }

  return (
    <header className="sticky top-0 z-30 border-b border-edge bg-canvas print:hidden">
      <a href="#main-content" className="sr-only z-50 rounded-xl bg-surface px-4 py-2 font-bold focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
        Skip to content
      </a>
      <nav aria-label="Main navigation" className="site-navigation editorial-container grid h-[var(--app-nav-height)] grid-cols-[1fr_auto] items-center gap-2 lg:grid-cols-[1fr_auto_1fr]">
        <BrandLink className="w-fit [&_img]:size-8 sm:[&_img]:size-10" />
        <ul className="hidden items-center gap-0.5 lg:flex xl:gap-1">{pageLinks()}</ul>
        <div className="flex items-center justify-end gap-1 sm:gap-2">
          <Link href="/dashboard" aria-label="Open Dashboard" aria-current={pathname === "/dashboard" ? "page" : undefined}
            className={cn(buttonVariants({ variant: "primary" }), "px-2.5 sm:px-4 aria-[current=page]:bg-brand-hover")}>
            Dashboard
          </Link>
          <details ref={menu} className="group relative" onBlur={(event) => {
            if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close();
          }} onKeyDown={(event) => {
            if (event.key === "Escape" && event.currentTarget.open) {
              close();
              event.currentTarget.querySelector("summary")?.focus();
            }
          }}>
            <summary aria-label="Settings and navigation" className={cn(
              buttonVariants({ variant: "ghost", size: "icon" }),
              "size-11 list-none p-0 group-open:bg-pill [&::-webkit-details-marker]:hidden",
              (isUnder("/settings") || isUnder("/admin")) && "bg-pill",
            )}>
              <Settings className="hidden size-5 lg:block" aria-hidden="true" />
              <Menu className="size-5 lg:hidden" aria-hidden="true" />
            </summary>
            <div role="navigation" aria-label="Workspace settings and pages" className="editorial-panel absolute top-full right-0 mt-2 w-52 p-2">
              <ul className="mb-1 border-b border-edge pb-1 lg:hidden">{pageLinks()}</ul>
              <ul>
                {settings.map(({ href, label }) => (
                  <li key={href}>
                    <Link href={href} onNavigate={close} aria-current={pathname === href ? "page" : undefined}
                      className="flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-ink hover:bg-sage aria-[current=page]:bg-pill">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </details>
        </div>
      </nav>
    </header>
  );
}
