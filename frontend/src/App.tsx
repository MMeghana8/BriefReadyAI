import { QueryClient, QueryClientProvider, useMutation, useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { SavedProjectsDrawer } from './components/SavedProjectsDrawer';
import { useLocalWorkspace } from './hooks/useLocalWorkspace';
import { ClarificationPage } from './pages/ClarificationPage';
import { EditBriefPage } from './pages/EditBriefPage';
import { ExportPage } from './pages/ExportPage';
import { GeneratorPage } from './pages/GeneratorPage';
import { HomePage } from './pages/HomePage';
import { ReliabilityPage } from './pages/ReliabilityPage';
import { ResultsPage } from './pages/ResultsPage';
import { ApiError, api } from './services/api';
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
  const lastAnalyzePayloadRef = useRef<AnalyzeRequestPayload | null>(null);
  const navigate = useNavigate();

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

  const configQuery = useQuery({
    queryKey: ['config'],
    queryFn: api.getConfig,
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
        savedCount={savedAnalyses.length}
        hasActiveAnalysis={Boolean(activeAnalysis)}
        pendingClarificationsCount={pendingCount}
        onOpenHistory={() => setHistoryOpen(true)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 focus:outline-none sm:px-6 sm:py-8 lg:px-10"
        >
          <Routes>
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
