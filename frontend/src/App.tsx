import { QueryClient, QueryClientProvider, useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { SavedProjectsDrawer } from './components/SavedProjectsDrawer';
import { useLocalWorkspace } from './hooks/useLocalWorkspace';
import { EditBriefPage } from './pages/EditBriefPage';
import { ExportPage } from './pages/ExportPage';
import { GeneratorPage } from './pages/GeneratorPage';
import { HomePage } from './pages/HomePage';
import { ResultsPage } from './pages/ResultsPage';
import { api } from './services/api';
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
    mutationFn: (payload: AnalyzeRequestPayload) => api.analyzeRequest(payload),
    onSuccess: (data) => {
      setActiveAnalysis(data);
      navigate('/results');
    },
  });

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row">
      <Navbar
        health={healthQuery.data}
        savedCount={savedAnalyses.length}
        hasActiveAnalysis={Boolean(activeAnalysis)}
        onOpenHistory={() => setHistoryOpen(true)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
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
