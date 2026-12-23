'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useChatThreads } from '@/hooks/useChatThreads';

const NavContext = createContext<{ openNav: () => void } | null>(null);

/** Lets the page header show a menu button that opens the sidebar drawer on small screens. */
export function useAppShell() {
  return useContext(NavContext);
}

const ICON_PATHS: Record<string, string> = {
  key: 'M15 7a3 3 0 1 1-2.6 4.5L5 19v-3h3v-3h3l1.5-1.5A3 3 0 0 1 15 7z',
  chat: 'M4 5h16v10H8l-4 4V5z',
  office: 'M3 21V9l9-6 9 6v12M9 21v-6h6v6',
  dashboard: 'M4 13h6V4H4v9zm10 7h6v-9h-6v9zM4 20h6v-4H4v4zm10-11h6V4h-6v5z',
  status: 'M4 12h4l3-7 4 14 3-7h2',
  plus: 'M12 5v14M5 12h14',
};

function Icon({ name, className = 'h-4 w-4' }: { name: keyof typeof ICON_PATHS; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}

const NAV = [
  { href: '/chat', label: 'Chat', icon: 'chat' },
  { href: '/', label: 'Office', icon: 'office' },
  { href: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
  { href: '/status', label: 'Status', icon: 'status' },
  { href: '/keys', label: 'Keys', icon: 'key' },
] as const;

function isActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

function Sidebar() {
  const pathname = usePathname();
  const { threads } = useChatThreads();

  return (
    <nav aria-label="Main" className="flex h-full flex-col gap-1 bg-surface px-3 py-4">
      <Link href="/chat" className="mb-3 flex items-center gap-2 px-2">
        <span className="h-2 w-2 rounded-full bg-saffron" />
        <span className="h-2 w-2 rounded-full bg-ink" />
        <span className="h-2 w-2 rounded-full bg-india-green" />
        <span className="ml-1 text-[14px] font-semibold tracking-tight text-ink">Bharat AI Office</span>
      </Link>

      <Link
        href="/chat"
        className="mb-3 flex min-h-11 items-center gap-2 rounded-xl border border-line px-3 text-[13px] font-medium text-ink transition-colors hover:border-violet/50 hover:bg-violet/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet/50"
      >
        <Icon name="plus" /> New chat
      </Link>

      {NAV.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={`flex min-h-10 items-center gap-3 rounded-xl px-3 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet/50 ${
              active ? 'bg-violet/15 text-violet' : 'text-ink-muted hover:bg-line/40 hover:text-ink'
            }`}
          >
            <Icon name={item.icon} /> {item.label}
          </Link>
        );
      })}

      <p className="mb-1 mt-5 px-3 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">Recent chats</p>
      <div className="-mx-1 flex-1 overflow-y-auto px-1">
        {threads.length === 0 && <p className="px-3 text-[12px] text-ink-faint">No chats yet.</p>}
        {threads.map((t) => {
          const href = `/chat/${t.id}`;
          const active = pathname === href;
          return (
            <Link
              key={t.id}
              href={href}
              title={t.title}
              aria-current={active ? 'page' : undefined}
              className={`flex min-h-9 items-center gap-2 rounded-lg px-3 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet/50 ${
                active ? 'bg-line/60 text-ink' : 'text-ink-muted hover:bg-line/30 hover:text-ink'
              }`}
            >
              {t.project_created_at && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-cyan" title="Started a project" />}
              <span className="truncate">{t.title}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

/**
 * The app frame: a persistent left sidebar on large screens, an off-canvas
 * drawer below `lg`. Pages render their own header (HudBar) inside it.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <NavContext.Provider value={{ openNav: () => setOpen(true) }}>
      <div className="flex min-h-screen bg-void">
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-line lg:block">
          <Sidebar />
        </aside>
        {open && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
            <button type="button" aria-label="Close navigation" className="absolute inset-0 bg-void/70 backdrop-blur-sm" onClick={() => setOpen(false)} />
            <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] border-r border-line shadow-elevated animate-fade-slide-up">
              <Sidebar />
            </aside>
          </div>
        )}
        <div className="flex min-w-0 flex-1 flex-col">{children}</div>
      </div>
    </NavContext.Provider>
  );
}
