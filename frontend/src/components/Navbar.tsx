import {
  CheckSquare,
  Download,
  FileCheck2,
  FileSearch,
  FolderClock,
  Home,
  LayoutList,
  Menu,
  PenLine,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import type { HealthResponse } from '../types/analysis';

interface NavbarProps {
  health?: HealthResponse;
  savedCount: number;
  hasActiveAnalysis: boolean;
  onOpenHistory: () => void;
}

export function Navbar({
  health,
  savedCount,
  hasActiveAnalysis,
  onOpenHistory,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { to: '/', label: 'Home', icon: <Home className="h-4 w-4" />, end: true },
    { to: '/generate', label: 'Brief Generator', icon: <PenLine className="h-4 w-4" /> },
    {
      to: '/results',
      label: 'Analysis Results',
      icon: <LayoutList className="h-4 w-4" />,
      badge: hasActiveAnalysis ? 'Ready' : undefined,
    },
    { to: '/edit', label: 'Edit Brief', icon: <CheckSquare className="h-4 w-4" /> },
    { to: '/export', label: 'Export', icon: <Download className="h-4 w-4" /> },
  ];

  const statusPill = health ? (
    health.llm_configured ? (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
        <span className="h-2 w-2 rounded-full bg-emerald-500" />
        Gemini Ready
      </span>
    ) : (
      <span
        className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800"
        title="Backend is running, but GEMINI_API_KEY is not configured in backend/.env"
      >
        <span className="h-2 w-2 rounded-full bg-amber-500" />
        API Key Required
      </span>
    )
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
      <span className="h-2 w-2 rounded-full bg-slate-400" />
      Checking API...
    </span>
  );

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        <NavLink to="/" className="flex shrink-0 items-center gap-2.5 text-left">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm">
            <FileCheck2 className="h-5 w-5" />
          </div>
          <div>
            <span className="block text-base font-bold tracking-tight text-slate-900">
              BriefReady AI
            </span>
            <span className="hidden text-[11px] text-slate-500 xl:block">
              From Vague Ideas to Verified Project Briefs
            </span>
          </div>
        </NavLink>

        {/* Desktop 5-Page Navigation */}
        <nav aria-label="Primary Navigation" className="hidden items-center gap-1 lg:flex">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  isActive
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              {item.icon}
              <span>{item.label}</span>
              {item.badge && (
                <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                  {item.badge}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Desktop Right Actions */}
        <div className="hidden items-center gap-2.5 lg:flex">
          {statusPill}
          <button
            type="button"
            onClick={onOpenHistory}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <FolderClock className="h-4 w-4 text-slate-500" />
            Saved ({savedCount})
          </button>
          <NavLink
            to="/generate"
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700"
          >
            <FileSearch className="h-3.5 w-3.5" />
            New Brief
          </NavLink>
        </div>

        {/* Mobile Menu Toggle */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="space-y-3 border-t border-slate-200 bg-white px-4 py-3 lg:hidden">
          <nav aria-label="Mobile Navigation" className="grid grid-cols-1 gap-1">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center justify-between rounded-lg px-3 py-2 text-sm font-semibold ${
                    isActive
                      ? 'bg-blue-50 text-blue-700'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`
                }
              >
                <span className="inline-flex items-center gap-2">
                  {item.icon}
                  {item.label}
                </span>
                {item.badge && (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] text-emerald-700">
                    {item.badge}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            {statusPill}
            <button
              type="button"
              onClick={() => {
                onOpenHistory();
                setMobileOpen(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
            >
              <FolderClock className="h-4 w-4" />
              Saved Briefs ({savedCount})
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
