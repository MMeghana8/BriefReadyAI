import {
  BarChart3,
  CheckSquare,
  Download,
  FileCheck2,
  FileSearch,
  FolderClock,
  Home,
  LayoutList,
  LogOut,
  Menu,
  MessageSquareMore,
  PanelLeftClose,
  PanelLeftOpen,
  PenLine,
  UserCheck,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import type { AuthUser, HealthResponse } from '../types/analysis';

interface NavbarProps {
  health?: HealthResponse;
  user?: AuthUser | null;
  savedCount: number;
  hasActiveAnalysis: boolean;
  pendingClarificationsCount?: number;
  onOpenHistory: () => void;
  onLogout?: () => void;
  isLoggingOut?: boolean;
}

const SIDEBAR_STORAGE_KEY = 'briefready_sidebar_collapsed_v1';

export function Navbar({
  health,
  user,
  savedCount,
  hasActiveAnalysis,
  pendingClarificationsCount = 0,
  onOpenHistory,
  onLogout,
  isLoggingOut = false,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, String(collapsed));
    } catch {
      // Ignore storage failures
    }
  }, [collapsed]);

  const navItems = [
    { to: '/', label: 'Home', icon: <Home className="h-4 w-4 shrink-0" />, end: true },
    { to: '/generate', label: 'Brief Generator', icon: <PenLine className="h-4 w-4 shrink-0" /> },
    {
      to: '/results',
      label: 'Analysis Results',
      icon: <LayoutList className="h-4 w-4 shrink-0" />,
      badge: hasActiveAnalysis ? 'Ready' : undefined,
    },
    {
      to: '/clarify',
      label: 'Clarification Loop',
      icon: <MessageSquareMore className="h-4 w-4 shrink-0" />,
      badge: pendingClarificationsCount > 0 ? String(pendingClarificationsCount) : undefined,
    },
    { to: '/edit', label: 'Edit Brief', icon: <CheckSquare className="h-4 w-4 shrink-0" /> },
    { to: '/export', label: 'Export', icon: <Download className="h-4 w-4 shrink-0" /> },
    { to: '/reliability', label: 'Reliability & Eval', icon: <BarChart3 className="h-4 w-4 shrink-0" /> },
  ];

  const statusLabel = health
    ? health.llm_configured
      ? 'Gemini Ready'
      : 'API Key Required'
    : 'Checking API...';

  const statusDotClass = health
    ? health.llm_configured
      ? 'bg-emerald-500'
      : 'bg-amber-500'
    : 'bg-slate-400';

  const statusContainerClass = health
    ? health.llm_configured
      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
      : 'border-amber-200 bg-amber-50 text-amber-800'
    : 'border-slate-200 bg-slate-100 text-slate-600';

  const renderSidebarBody = (isCompact: boolean, onNavigate?: () => void) => (
    <div className="flex h-full flex-col justify-between bg-white">
      <div>
        {/* Brand + Minimize / Expand Toggle */}
        <div
          className={`flex items-center border-b border-slate-200 py-4 ${
            isCompact ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          {!isCompact && (
            <NavLink
              to="/"
              onClick={onNavigate}
              className="flex min-w-0 items-center gap-2.5 text-left"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm">
                <FileCheck2 className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <span className="block truncate text-base font-bold tracking-tight text-slate-900">
                  BriefReady AI
                </span>
                <span className="block truncate text-[11px] text-slate-500">
                  Verified Project Briefs
                </span>
              </div>
            </NavLink>
          )}

          {!onNavigate && (
            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
              aria-label={isCompact ? 'Expand side panel' : 'Minimize side panel'}
              title={isCompact ? 'Expand side panel' : 'Minimize side panel'}
            >
              {isCompact ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <div className={isCompact ? 'px-2 py-4' : 'px-3 py-4'}>
          {!isCompact && (
            <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Workspace
            </p>
          )}
          <nav aria-label="Primary Navigation" className={isCompact ? 'space-y-1.5' : 'mt-2 space-y-1'}>
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={onNavigate}
                title={item.label}
                aria-label={item.label}
                className={({ isActive }) =>
                  `relative flex items-center rounded-xl transition ${
                    isCompact
                      ? 'justify-center p-2.5'
                      : 'justify-between px-3 py-2.5 text-sm font-semibold'
                  } ${
                    isActive
                      ? 'bg-blue-50 text-blue-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`
                }
              >
                <span className="flex items-center gap-2.5">
                  {item.icon}
                  {!isCompact && <span>{item.label}</span>}
                </span>

                {!isCompact && item.badge && (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                    {item.badge}
                  </span>
                )}

                {isCompact && item.badge && (
                  <span
                    className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-emerald-500"
                    aria-hidden="true"
                  />
                )}
              </NavLink>
            ))}
          </nav>

          {/* Actions */}
          <div className="mt-5 space-y-2 border-t border-slate-100 pt-4">
            <NavLink
              to="/generate"
              onClick={onNavigate}
              title="New Brief"
              aria-label="New Brief"
              className={`flex w-full items-center justify-center rounded-xl bg-blue-600 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700 ${
                isCompact ? 'p-2.5' : 'gap-2 px-3 py-2.5'
              }`}
            >
              <FileSearch className="h-4 w-4 shrink-0" />
              {!isCompact && <span>New Brief</span>}
            </NavLink>

            <button
              type="button"
              onClick={() => {
                onOpenHistory();
                onNavigate?.();
              }}
              title={`Saved Briefs (${savedCount})`}
              aria-label={`Saved Briefs (${savedCount})`}
              className={`flex w-full items-center justify-center rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 transition hover:bg-slate-50 ${
                isCompact ? 'p-2.5' : 'gap-2 px-3 py-2.5'
              }`}
            >
              <FolderClock className="h-4 w-4 shrink-0 text-slate-500" />
              {!isCompact && <span>Saved Briefs ({savedCount})</span>}
            </button>
          </div>
        </div>
      </div>

      {/* API Status + Mobile Account Footer */}
      <div className={isCompact ? 'space-y-2 border-t border-slate-200 p-2.5' : 'space-y-2.5 border-t border-slate-200 p-4'}>
        {user && !isCompact && onLogout && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 lg:hidden">
            <div className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 shrink-0 text-blue-600" />
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-slate-900">{user.display_name}</p>
                <p className="truncate text-[11px] text-slate-500">{user.email}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onLogout();
                onNavigate?.();
              }}
              disabled={isLoggingOut}
              className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              {isLoggingOut ? 'Logging out...' : 'Log Out'}
            </button>
          </div>
        )}
        <span
          title={statusLabel}
          className={`inline-flex w-full items-center rounded-lg border text-xs font-semibold ${
            isCompact ? 'justify-center py-2' : 'gap-2 px-3 py-2'
          } ${statusContainerClass}`}
        >
          <span className={`h-2 w-2 shrink-0 rounded-full ${statusDotClass}`} />
          {!isCompact && <span className="truncate">{statusLabel}</span>}
        </span>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sticky Left Side Panel (Collapsible) */}
      <aside
        className={`hidden shrink-0 border-r border-slate-200 bg-white transition-all duration-200 lg:sticky lg:top-0 lg:block lg:h-screen ${
          collapsed ? 'w-16' : 'w-64'
        }`}
      >
        {renderSidebarBody(collapsed)}
      </aside>

      {/* Mobile Top Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
        <NavLink to="/" className="flex items-center gap-2.5 text-left">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm">
            <FileCheck2 className="h-4 w-4" />
          </div>
          <span className="text-base font-bold tracking-tight text-slate-900">BriefReady AI</span>
        </NavLink>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusContainerClass}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${statusDotClass}`} />
            {health ? (health.llm_configured ? 'Ready' : 'Key Req') : 'API...'}
          </span>

          {user && onLogout && (
            <button
              type="button"
              onClick={onLogout}
              disabled={isLoggingOut}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              aria-label="Log out"
              title={`Log out (${user.email})`}
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
            aria-label="Open side navigation"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Mobile Slide-Out Side Panel Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col bg-white shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-3.5 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              aria-label="Close side navigation"
            >
              <X className="h-5 w-5" />
            </button>
            {renderSidebarBody(false, () => setMobileOpen(false))}
          </div>
        </div>
      )}
    </>
  );
}
