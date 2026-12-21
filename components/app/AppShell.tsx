"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/marketing/Chrome";
import { ThemeToggle } from "@/components/ThemeToggle";
import { cn } from "@/lib/cn";

const NAV = [
  { href: "/home", label: "Dashboard", icon: <path d="M3 10l7-6 7 6v7a1 1 0 01-1 1h-4v-5H8v5H4a1 1 0 01-1-1z" /> },
  { href: "/resume", label: "Resume", icon: <path d="M5 2h7l3 3v13H5zM12 2v4h3" /> },
  { href: "/interview/new", label: "New interview", icon: <path d="M10 4v12M4 10h12" /> },
  { href: "/history", label: "History", icon: <path d="M10 5v5l3 2M3 10a7 7 0 1 0 2-4.9M3 4v3h3" /> },
];

export function AppShell({ email, children }: { email?: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const [menu, setMenu] = React.useState(false);

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-40 border-b border-line bg-canvas/85 backdrop-blur-xl">
        <div className="mx-auto flex h-14 w-full max-w-7xl items-center gap-3 px-4 sm:px-6">
          <Link href="/home" aria-label="InterviewIQPlus dashboard" className="rounded-md">
            <Logo />
          </Link>

          <nav aria-label="Main" className="ml-4 hidden items-center gap-1 md:flex">
            {NAV.map((n) => {
              const active = pathname === n.href || (n.href !== "/home" && pathname.startsWith(n.href));
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-base font-medium transition-colors",
                    active
                      ? "bg-surface-hover text-content"
                      : "text-content-secondary hover:bg-surface-hover hover:text-content",
                  )}
                >
                  <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor"
                    strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    {n.icon}
                  </svg>
                  {n.label}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle className="hidden sm:inline-flex" />
            {email && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMenu((v) => !v)}
                  aria-expanded={menu}
                  aria-haspopup="menu"
                  className="inline-flex size-8 items-center justify-center rounded-full bg-ink-800 text-xs font-bold uppercase text-white dark:bg-surface-raised dark:ring-1 dark:ring-line-strong dark:text-content"
                  title={email}
                >
                  {email.slice(0, 2)}
                </button>
                {menu && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setMenu(false)} aria-hidden="true" />
                    <div role="menu" className="absolute right-0 z-20 mt-2 w-56 animate-scale-in overflow-hidden rounded-lg border border-line bg-surface shadow-lg">
                      <p className="truncate border-b border-line px-3.5 py-2.5 text-sm text-content-secondary">{email}</p>
                      <div className="p-1 sm:hidden"><ThemeToggle className="w-full justify-center" /></div>
                      <form action="/api/auth/logout" method="post">
                        <button
                          type="submit"
                          role="menuitem"
                          className="w-full px-3.5 py-2.5 text-left text-base text-content-secondary transition-colors hover:bg-surface-hover hover:text-content"
                        >
                          Sign out
                        </button>
                      </form>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Mobile nav */}
        <nav aria-label="Main" className="scrollbar-slim flex gap-1 overflow-x-auto border-t border-line px-4 py-1.5 md:hidden">
          {NAV.map((n) => {
            const active = pathname === n.href || (n.href !== "/home" && pathname.startsWith(n.href));
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium",
                  active ? "bg-surface-hover text-content" : "text-content-secondary",
                )}
              >
                {n.label}
              </Link>
            );
          })}
        </nav>
      </header>

      <main id="main" className="mx-auto w-full max-w-7xl px-4 py-7 sm:px-6">{children}</main>
    </div>
  );
}

export function PageHeader({
  title, description, action,
}: { title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h1 className="text-2xl font-bold tracking-[-0.025em] text-content">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-md text-content-secondary">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
