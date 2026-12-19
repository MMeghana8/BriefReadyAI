import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, LogOut, UserCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { SavedProjectsDrawer } from './components/SavedProjectsDrawer';
import { useLocalWorkspace } from './hooks/useLocalWorkspace';
import { ClarificationPage } from './pages/ClarificationPage';
import { EditBriefPage } from './pages/EditBriefPage';
import { ExportPage } from './pages/ExportPage';
import { GeneratorPage } from './pages/GeneratorPage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { ReliabilityPage } from './pages/ReliabilityPage';
import { ResultsPage } from './pages/ResultsPage';
import { ApiError, api, setUnauthorizedHandler } from './services/api';
import type { AnalyzeRequestPayload } from './types/analysis';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function AppShell() {
  const [historyOpen, setHistoryOpen] = useState(false);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const lastAnalyzePayloadRef = useRef<AnalyzeRequestPayload | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const qc = useQueryClient();

  const {
    draft,
    setDraft,
    activeAnalysis,
    setActiveAnalysis,
    updateActiveAnalysis,
    savedAnalyses,
    selectSavedAnalysis,
    deleteSavedAnalysis,
  } = useLocalWorkspace();

  const healthQuery = useQuery({
    queryKey: ['health'],
    queryFn: api.getHealth,
  });

  const sessionQuery = useQuery({
    queryKey: ['authSession'],
    queryFn: async () => {
      try {
        return await api.getSession();
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          return { authenticated: false, user: null };
        }
        throw err;
      }
    },
    retry: false,
  });

  const isAuthenticated = Boolean(sessionQuery.data?.authenticated && sessionQuery.data?.user);
  const currentUser = isAuthenticated ? sessionQuery.data!.user! : null;

  const configQuery = useQuery({
    queryKey: ['config'],
    queryFn: api.getConfig,
  });

  useEffect(() => {
    setUnauthorizedHandler(() => {
      qc.setQueryData(['authSession'], { authenticated: false, user: null });
      setSessionNotice('Your session has expired. Please log in again.');
      navigate('/login', { replace: true });
    });
    return () => setUnauthorizedHandler(null);
  }, [navigate, qc]);

  const fromPath =
    (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || '/';
  const postLoginPath = fromPath === '/login' ? '/' : fromPath;

  const loginMutation = useMutation({
    mutationFn: ({ email, password }: { email: string; password: string }) =>
      api.login(email, password),
    onSuccess: (data) => {
      setSessionNotice(null);
      qc.setQueryData(['authSession'], {
        authenticated: true,
        user: data.user,
        expires_at: data.expires_at,
      });
      navigate(postLoginPath, { replace: true });
    },
  });

  const logoutMutation = useMutation({
    mutationFn: api.logout,
    onSettled: () => {
      qc.setQueryData(['authSession'], { authenticated: false, user: null });
      qc.removeQueries({ queryKey: ['evaluation'] });
      setSessionNotice(null);
      navigate('/login', { replace: true });
    },
  });

  const analyzeMutation = useMutation({
    mutationFn: (payload: AnalyzeRequestPayload) => {
      lastAnalyzePayloadRef.current = payload;
      return api.analyzeRequest(payload);
    },
    onSuccess: (data) => {
      setActiveAnalysis(data);
      navigate('/results');
    },
  });

  const clarifyMutation = useMutation({
    mutationFn: async (clientReply: string) => {
      if (!activeAnalysis) {
        throw new ApiError('No active analysis found to clarify.', 400, 'validation', false);
      }
      return api.clarifyRequest({
        project_name: activeAnalysis.project_name,
        client_name: activeAnalysis.client_name,
        original_text: activeAnalysis.intake.original_text,
        output_language: activeAnalysis.intake.output_language,
        client_reply: clientReply,
        requirements: activeAnalysis.requirements,
        ambiguities: activeAnalysis.ambiguities,
        missing_decisions: activeAnalysis.missing_decisions,
        contradictions: activeAnalysis.contradictions,
        deliverables: activeAnalysis.deliverables,
        change_log: activeAnalysis.change_log ?? [],
        reply_history: activeAnalysis.reply_history ?? [],
      });
    },
    onSuccess: (data) => {
      updateActiveAnalysis((curr) => ({
        ...curr,
        summary: data.summary,
        requirements: data.requirements,
        ambiguities: data.ambiguities,
        missing_decisions: data.missing_decisions,
        contradictions: data.contradictions,
        deliverables: data.deliverables,
        questions: data.questions,
        brief: data.brief,
        change_log: data.change_log,
        reply_history: data.reply_history,
      }));
    },
  });

  if (sessionQuery.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div
          role="status"
          className="inline-flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-medium text-slate-700 shadow-sm"
        >
          <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
          Verifying session...
        </div>
      </div>
    );
  }

  // Public Login route
  if (!isAuthenticated) {
    return (
      <Routes>
        <Route
          path="/login"
          element={
            <LoginPage
              onLogin={async (email, password) => {
                await loginMutation.mutateAsync({ email, password });
              }}
              isSubmitting={loginMutation.isPending}
              errorMessage={loginMutation.error?.message || null}
              sessionNotice={sessionNotice}
            />
          }
        />
        <Route
          path="*"
          element={<Navigate to="/login" replace state={{ from: location }} />}
        />
      </Routes>
    );
  }

  const pendingCount = activeAnalysis
    ? activeAnalysis.requirements.filter((r) => r.status !== 'confirmed').length +
      activeAnalysis.ambiguities.filter((a) => !a.resolved).length +
      activeAnalysis.missing_decisions.filter((m) => !m.resolved).length +
      activeAnalysis.contradictions.filter((c) => c.resolution_status === 'unresolved').length
    : 0;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-blue-600 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>

      <Navbar
        health={healthQuery.data}
        user={currentUser}
        savedCount={savedAnalyses.length}
        hasActiveAnalysis={Boolean(activeAnalysis)}
        pendingClarificationsCount={pendingCount}
        onOpenHistory={() => setHistoryOpen(true)}
        onLogout={() => logoutMutation.mutate()}
        isLoggingOut={logoutMutation.isPending}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Desktop Dashboard Header Bar with Admin Account & Logout */}
        <div className="hidden items-center justify-between border-b border-slate-200 bg-white px-6 py-2.5 lg:flex lg:px-10">
          <p className="text-xs font-medium text-slate-500">
            Authenticated Workspace &middot; Evidence-Verified Requirement Engineering
          </p>
          <div className="flex items-center gap-3">
            <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs">
              <UserCheck className="h-3.5 w-3.5 text-blue-600" />
              <span className="font-semibold text-slate-800">
                {currentUser?.display_name || 'Admin Account'}
              </span>
              <span className="text-slate-400">&middot;</span>
              <span className="text-slate-600">{currentUser?.email}</span>
            </div>
            <button
              type="button"
              onClick={() => logoutMutation.mutate()}
              disabled={logoutMutation.isPending}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5 text-slate-500" />
              {logoutMutation.isPending ? 'Logging out...' : 'Log Out'}
            </button>
          </div>
        </div>

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 focus:outline-none sm:px-6 sm:py-8 lg:px-10"
        >
          <Routes>
            <Route path="/login" element={<Navigate to={postLoginPath} replace />} />
            <Route path="/" element={<HomePage activeAnalysis={activeAnalysis} />} />
            <Route
              path="/generate"
              element={
                <GeneratorPage
                  draft={draft}
                  onDraftChange={setDraft}
                  onAnalyze={(payload) => analyzeMutation.mutate(payload)}
                  isAnalyzing={analyzeMutation.isPending}
                  errorMessage={analyzeMutation.error?.message || null}
                  canRetry={
                    analyzeMutation.error instanceof ApiError && analyzeMutation.error.retryable
                  }
                  onRetry={() => {
                    if (lastAnalyzePayloadRef.current) {
                      analyzeMutation.mutate(lastAnalyzePayloadRef.current);
                    }
                  }}
                  maxChars={configQuery.data?.max_request_chars}
                  activeAnalysis={activeAnalysis}
                />
              }
            />
            <Route
              path="/results"
              element={
                <ResultsPage
                  analysis={activeAnalysis}
                  savedCount={savedAnalyses.length}
                  onUpdateAnalysis={updateActiveAnalysis}
                  onOpenHistory={() => setHistoryOpen(true)}
                />
              }
            />
            <Route
              path="/clarify"
              element={
                <ClarificationPage
                  analysis={activeAnalysis}
                  savedCount={savedAnalyses.length}
                  isClarifying={clarifyMutation.isPending}
                  clarifyError={clarifyMutation.error?.message || null}
                  onSubmitReply={async (reply) => {
                    await clarifyMutation.mutateAsync(reply);
                  }}
                  onOpenHistory={() => setHistoryOpen(true)}
                />
              }
            />
            <Route
              path="/edit"
              element={
                <EditBriefPage
                  analysis={activeAnalysis}
                  savedCount={savedAnalyses.length}
                  onUpdateAnalysis={updateActiveAnalysis}
                  onOpenHistory={() => setHistoryOpen(true)}
                />
              }
            />
            <Route
              path="/export"
              element={
                <ExportPage
                  analysis={activeAnalysis}
                  savedCount={savedAnalyses.length}
                  onOpenHistory={() => setHistoryOpen(true)}
                />
              }
            />
            <Route path="/reliability" element={<ReliabilityPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>

        <footer className="border-t border-slate-200 bg-white py-5 text-center text-xs text-slate-500">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-10">
            <span className="font-semibold text-slate-700">BriefReady AI</span> &mdash; From Vague
            Ideas to Verified Project Briefs &middot; Deterministic Evidence Verification Engine
          </div>
        </footer>
      </div>

      <SavedProjectsDrawer
        open={historyOpen}
        projects={savedAnalyses}
        activeId={activeAnalysis?.analysis_id}
        onSelect={(project) => {
          selectSavedAnalysis(project);
          navigate('/results');
        }}
        onDelete={deleteSavedAnalysis}
        onClose={() => setHistoryOpen(false)}
      />
    </div>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AppShell />
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
