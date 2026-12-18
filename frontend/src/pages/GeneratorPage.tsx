import { Link } from 'react-router-dom';
import type { InputDraft } from '../hooks/useLocalWorkspace';
import type { AnalyzeResponse, OutputLanguage } from '../types/analysis';
import { InputWorkspace } from '../components/InputWorkspace';

interface GeneratorPageProps {
  draft: InputDraft;
  onDraftChange: (next: InputDraft) => void;
  onAnalyze: (payload: {
    project_name: string;
    client_name?: string;
    raw_request: string;
    output_language: OutputLanguage;
  }) => void;
  isAnalyzing: boolean;
  errorMessage?: string | null;
  onRetry?: () => void;
  canRetry?: boolean;
  maxChars?: number;
  activeAnalysis: AnalyzeResponse | null;
}

export function GeneratorPage({
  draft,
  onDraftChange,
  onAnalyze,
  isAnalyzing,
  errorMessage,
  onRetry,
  canRetry,
  maxChars,
  activeAnalysis,
}: GeneratorPageProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Brief Generator</h1>
          <p className="mt-1 text-sm text-slate-600">
            Enter a project name and paste or dictate the unstructured client request.
          </p>
        </div>

        {activeAnalysis && (
          <Link
            to="/results"
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50"
          >
            View Last Analysis ({activeAnalysis.project_name}) &rarr;
          </Link>
        )}
      </div>

      <InputWorkspace
        draft={draft}
        onDraftChange={onDraftChange}
        onAnalyze={onAnalyze}
        isAnalyzing={isAnalyzing}
        errorMessage={errorMessage}
        onRetry={onRetry}
        canRetry={canRetry}
        maxChars={maxChars}
      />
    </div>
  );
}
