import {
  AlertCircle,
  Check,
  Copy,
  Eye,
  EyeOff,
  FileCheck2,
  Loader2,
  LogIn,
  MessageSquareMore,
  Mic,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';

export const ADMIN_DEMO_EMAIL = 'admin@briefready.ai';
export const ADMIN_DEMO_PASSWORD = 'BriefReady@Admin2026';

interface LoginPageProps {
  onLogin: (email: string, password: string) => Promise<void>;
  isSubmitting: boolean;
  errorMessage?: string | null;
  sessionNotice?: string | null;
}

export function LoginPage({
  onLogin,
  isSubmitting,
  errorMessage,
  sessionNotice,
}: LoginPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<'email' | 'password' | null>(null);

  const handleCopy = async (field: 'email' | 'password', value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Fallback: fill the field if clipboard API is restricted
      if (field === 'email') setEmail(value);
      if (field === 'password') setPassword(value);
    }
  };

  const handleFillDemo = () => {
    setEmail(ADMIN_DEMO_EMAIL);
    setPassword(ADMIN_DEMO_PASSWORD);
    setValidationError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setValidationError(null);

    if (!email.trim()) {
      setValidationError('Please enter your email or username.');
      return;
    }
    if (!password) {
      setValidationError('Please enter your password.');
      return;
    }

    try {
      await onLogin(email.trim(), password);
    } catch {
      // Error message is surfaced via errorMessage prop
    }
  };

  const activeError = validationError || errorMessage;

  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto grid w-full max-w-5xl grid-cols-1 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:grid-cols-2">
        {/* Left Column: Branding & Feature Highlights */}
        <section className="flex flex-col justify-between border-b border-slate-200 bg-slate-900 p-8 text-white sm:p-10 lg:border-b-0 lg:border-r">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
                <FileCheck2 className="h-5 w-5" />
              </div>
              <div>
                <span className="block text-lg font-bold tracking-tight">BriefReady AI</span>
                <span className="block text-xs text-slate-400">
                  From Vague Ideas to Verified Project Briefs
                </span>
              </div>
            </div>

            <h1 className="mt-8 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Welcome back to BriefReady AI
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-base">
              Turn unclear client requests into structured, actionable project briefs.
            </p>

            <ul className="mt-8 space-y-4">
              <li className="flex items-start gap-3">
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-500/20 text-blue-300">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">
                    AI-powered requirement analysis
                  </p>
                  <p className="text-xs text-slate-400">
                    Classifies confirmed scope, ambiguities, missing decisions, and contradictions.
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-3">
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-300">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">Evidence-backed confirmation</p>
                  <p className="text-xs text-slate-400">
                    Deterministic Python verification rejects unsupported or fabricated quotes.
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-3">
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-300">
                  <MessageSquareMore className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">Smart clarification workflow</p>
                  <p className="text-xs text-slate-400">
                    Match client replies against pending items with full before-and-after history.
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-3">
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-500/20 text-sky-300">
                  <Mic className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">Multilingual voice input</p>
                  <p className="text-xs text-slate-400">
                    Dictate and edit transcripts in English, Hindi, Kannada, and Telugu.
                  </p>
                </div>
              </li>
            </ul>
          </div>
        </section>

        {/* Right Column: Login Form & Admin Access */}
        <section className="flex flex-col justify-center p-6 sm:p-10">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Sign in to your workspace</h2>
            <p className="mt-1 text-xs text-slate-500">
              Authenticate to access the Brief Generator, Clarification Loop, and Brief Editor.
            </p>
          </div>

          {sessionNotice && (
            <div
              role="status"
              className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900"
            >
              {sessionNotice}
            </div>
          )}

          {/* Login Form */}
          <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
            <div>
              <label htmlFor="login-email" className="block text-sm font-semibold text-slate-800">
                Username / Email
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="username"
                disabled={isSubmitting}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                aria-invalid={Boolean(activeError)}
                placeholder="Enter your username"
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-50"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-sm font-semibold text-slate-800"
              >
                Password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  disabled={isSubmitting}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (validationError) setValidationError(null);
                  }}
                  aria-invalid={Boolean(activeError)}
                  placeholder="Enter your password"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-3.5 pr-10 text-sm text-slate-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-50"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-500 hover:text-slate-800 focus-visible:outline-none"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {activeError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{activeError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Signing in...
                </>
              ) : (
                <>
                  <LogIn className="h-4 w-4" />
                  Log In
                </>
              )}
            </button>
          </form>

          {/* Compact Admin Credentials */}
          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate">
                <span className="font-medium text-slate-500">Username:</span>{' '}
                <code className="font-mono font-semibold text-slate-800">{ADMIN_DEMO_EMAIL}</code>
              </span>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy('email', ADMIN_DEMO_EMAIL)}
                  aria-label="Copy username"
                  title="Copy username"
                  className="text-slate-400 transition hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  {copiedField === 'email' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleFillDemo}
                  className="font-medium text-blue-600 hover:text-blue-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  Auto-fill
                </button>
              </div>
            </div>
            <div className="mt-1 flex items-center justify-between gap-2">
              <span className="truncate">
                <span className="font-medium text-slate-500">Password:</span>{' '}
                <code className="font-mono font-semibold text-slate-800">{ADMIN_DEMO_PASSWORD}</code>
              </span>
              <button
                type="button"
                onClick={() => handleCopy('password', ADMIN_DEMO_PASSWORD)}
                aria-label="Copy password"
                title="Copy password"
                className="shrink-0 text-slate-400 transition hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                {copiedField === 'password' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
