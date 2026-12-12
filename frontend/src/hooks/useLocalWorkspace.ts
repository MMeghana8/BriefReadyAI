import { useCallback, useEffect, useState } from 'react';
import type { AnalyzeResponse, OutputLanguage } from '../types/analysis';

const ACTIVE_KEY = 'briefready_active_analysis_v1';
const HISTORY_KEY = 'briefready_saved_analyses_v1';
const DRAFT_KEY = 'briefready_input_draft_v1';

export interface InputDraft {
  projectName: string;
  clientName: string;
  rawRequest: string;
  outputLanguage: OutputLanguage;
}

const DEFAULT_DRAFT: InputDraft = {
  projectName: '',
  clientName: '',
  rawRequest: '',
  outputLanguage: 'English',
};

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function useLocalWorkspace() {
  const [draft, setDraft] = useState<InputDraft>(() => safeRead(DRAFT_KEY, DEFAULT_DRAFT));
  const [activeAnalysis, setActiveAnalysis] = useState<AnalyzeResponse | null>(() =>
    safeRead<AnalyzeResponse | null>(ACTIVE_KEY, null)
  );
  const [savedAnalyses, setSavedAnalyses] = useState<AnalyzeResponse[]>(() =>
    safeRead<AnalyzeResponse[]>(HISTORY_KEY, [])
  );

  useEffect(() => {
    safeWrite(DRAFT_KEY, draft);
  }, [draft]);

  useEffect(() => {
    if (activeAnalysis) {
      safeWrite(ACTIVE_KEY, activeAnalysis);
      setSavedAnalyses((prev) => {
        const filtered = prev.filter((item) => item.analysis_id !== activeAnalysis.analysis_id);
        const next = [activeAnalysis, ...filtered].slice(0, 15);
        safeWrite(HISTORY_KEY, next);
        return next;
      });
    } else {
      try {
        localStorage.removeItem(ACTIVE_KEY);
      } catch {
        // Ignore
      }
    }
  }, [activeAnalysis]);

  const updateActiveAnalysis = useCallback(
    (updater: (current: AnalyzeResponse) => AnalyzeResponse) => {
      setActiveAnalysis((prev) => (prev ? updater(prev) : prev));
    },
    []
  );

  const selectSavedAnalysis = useCallback((analysis: AnalyzeResponse) => {
    setActiveAnalysis(analysis);
  }, []);

  const deleteSavedAnalysis = useCallback(
    (analysisId: string) => {
      setSavedAnalyses((prev) => {
        const next = prev.filter((item) => item.analysis_id !== analysisId);
        safeWrite(HISTORY_KEY, next);
        return next;
      });
      setActiveAnalysis((prev) => (prev?.analysis_id === analysisId ? null : prev));
    },
    []
  );

  const startNewProject = useCallback(() => {
    setActiveAnalysis(null);
    setDraft(DEFAULT_DRAFT);
  }, []);

  return {
    draft,
    setDraft,
    activeAnalysis,
    setActiveAnalysis,
    updateActiveAnalysis,
    savedAnalyses,
    selectSavedAnalysis,
    deleteSavedAnalysis,
    startNewProject,
  };
}
