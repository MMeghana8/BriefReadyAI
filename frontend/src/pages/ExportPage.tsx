import { Check, Copy, Download, FileText } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { EmptyAnalysisState } from '../components/EmptyAnalysisState';
import { api } from '../services/api';
import type { AnalyzeResponse } from '../types/analysis';

interface ExportPageProps {
  analysis: AnalyzeResponse | null;
  savedCount: number;
  onOpenHistory: () => void;
}

export function ExportPage({ analysis, savedCount, onOpenHistory }: ExportPageProps) {
  const [copiedTarget, setCopiedTarget] = useState<'brief' | 'checklist' | 'questions' | null>(
    null
  );
  const [isExporting, setIsExporting] = useState<'md' | 'pdf' | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  if (!analysis) {
    return (
      <EmptyAnalysisState
        title="Nothing ready to export yet"
        description="Generate and review a project brief first to copy or download Markdown and PDF files."
        savedCount={savedCount}
        onOpenHistory={onOpenHistory}
      />
    );
  }

  const b = analysis.brief;
  const fmtList = (arr: string[]) =>
    arr.length ? arr.map((x) => `- ${x}`).join('\n') : '- To be confirmed';

  const plainBriefText = [
    `PROJECT BRIEF: ${analysis.project_name}`,
    analysis.client_name ? `Client: ${analysis.client_name}` : null,
    `Generated: ${new Date(analysis.analyzed_at).toLocaleString()}`,
    '',
    '1. Project Overview',
    b.project_overview || 'To be confirmed',
    '',
    '2. Project Objectives',
    fmtList(b.project_objectives),
    '',
    '3. Confirmed Scope',
    fmtList(b.confirmed_scope),
    '',
    '4. Functional Requirements',
    fmtList(b.functional_requirements),
    '',
    '5. Non-Functional Requirements',
    fmtList(b.non_functional_requirements),
    '',
    '6. Deliverables',
    fmtList(b.deliverables),
    '',
    '7. Technical Constraints',
    fmtList(b.technical_constraints),
    '',
    '8. Timeline',
    b.timeline || 'To be confirmed',
    '',
    '9. Responsibilities',
    fmtList(b.responsibilities),
    '',
    '10. Unresolved Decisions',
    fmtList(b.unresolved_decisions),
    '',
    '11. Acceptance Criteria',
    fmtList(b.acceptance_criteria),
  ]
    .filter((line) => line !== null)
    .join('\n');

  const checklistText =
    analysis.deliverables
      .map((d) => `- [${d.completed ? 'x' : ' '}] ${d.title}: ${d.description}`)
      .join('\n') || 'No deliverables listed.';

  const questionsText =
    analysis.questions
      .map(
        (q, i) =>
          `${i + 1}. [${q.priority.toUpperCase()}] ${q.question}\n   Reason: ${q.reason}`
      )
      .join('\n\n') || 'No clarification questions.';

  const copyText = async (target: 'brief' | 'checklist' | 'questions', text: string) => {
    setExportError(null);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTarget(target);
      setTimeout(() => setCopiedTarget(null), 2000);
    } catch {
      setExportError('Clipboard access failed in this browser context.');
    }
  };

  const handleDownloadMarkdown = async () => {
    setExportError(null);
    setIsExporting('md');
    try {
      const res = await api.exportMarkdown({
        project_name: analysis.project_name,
        client_name: analysis.client_name,
        analyzed_at: analysis.analyzed_at,
        brief: analysis.brief,
        deliverables: analysis.deliverables,
        questions: analysis.questions,
      });
      const blob = new Blob([res.markdown], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Markdown export failed.');
    } finally {
      setIsExporting(null);
    }
  };

  const handleDownloadPdf = async () => {
    setExportError(null);
    setIsExporting('pdf');
    try {
      const { blob, filename } = await api.exportPdf({
        project_name: analysis.project_name,
        client_name: analysis.client_name,
        analyzed_at: analysis.analyzed_at,
        brief: analysis.brief,
        deliverables: analysis.deliverables,
        questions: analysis.questions,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'PDF export failed.');
    } finally {
      setIsExporting(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">Export</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Export {analysis.project_name}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Copy individual sections to your clipboard or download the complete brief as Markdown or
            PDF.
          </p>
        </div>

        <Link
          to="/edit"
          className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          &larr; Back to Edit Brief
        </Link>
      </div>

      {exportError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
          {exportError}
        </div>
      )}

      {/* Copy & Download Action Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">Copy to Clipboard</h2>
          <p className="mt-1 text-xs text-slate-500">
            Paste directly into email, Slack, Notion, or Jira.
          </p>
          <div className="mt-4 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => copyText('brief', plainBriefText)}
              className="inline-flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-100"
            >
              <span>Copy Complete Brief</span>
              {copiedTarget === 'brief' ? (
                <span className="inline-flex items-center gap-1 text-xs text-emerald-700">
                  <Check className="h-4 w-4" /> Copied!
                </span>
              ) : (
                <Copy className="h-4 w-4 text-slate-500" />
              )}
            </button>

            <button
              type="button"
              onClick={() => copyText('checklist', checklistText)}
              className="inline-flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-100"
            >
              <span>Copy Deliverables Checklist ({analysis.deliverables.length})</span>
              {copiedTarget === 'checklist' ? (
                <span className="inline-flex items-center gap-1 text-xs text-emerald-700">
                  <Check className="h-4 w-4" /> Copied!
                </span>
              ) : (
                <Copy className="h-4 w-4 text-slate-500" />
              )}
            </button>

            <button
              type="button"
              onClick={() => copyText('questions', questionsText)}
              className="inline-flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-100"
            >
              <span>Copy Client Questions ({analysis.questions.length})</span>
              {copiedTarget === 'questions' ? (
                <span className="inline-flex items-center gap-1 text-xs text-emerald-700">
                  <Check className="h-4 w-4" /> Copied!
                </span>
              ) : (
                <Copy className="h-4 w-4 text-slate-500" />
              )}
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">Download Files</h2>
          <p className="mt-1 text-xs text-slate-500">
            Includes the 11-section brief, deliverables checklist, and clarification questions.
          </p>
          <div className="mt-4 flex flex-col gap-3">
            <button
              type="button"
              onClick={handleDownloadMarkdown}
              disabled={isExporting !== null}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3.5 text-sm font-semibold text-slate-800 shadow-sm hover:bg-slate-50 disabled:opacity-50"
            >
              <FileText className="h-4 w-4 text-blue-600" />
              {isExporting === 'md' ? 'Generating Markdown...' : 'Download Markdown (.md)'}
            </button>

            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isExporting !== null}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              {isExporting === 'pdf' ? 'Generating PDF...' : 'Download PDF (.pdf)'}
            </button>
          </div>
        </div>
      </div>

      {/* Live Preview */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
          Document Preview
        </h2>
        <pre className="mt-3 max-h-[480px] overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-4 font-sans text-xs leading-relaxed text-slate-800">
          {plainBriefText}
        </pre>
      </div>
    </div>
  );
}
