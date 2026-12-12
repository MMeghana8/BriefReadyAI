import { Check, Copy, Download, FileText, Pencil, RotateCcw, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../services/api';
import type { ClarificationQuestion, DeliverableItem, ProjectBrief } from '../types/analysis';
import { ConfirmDialog } from './ConfirmDialog';

interface ProjectBriefEditorProps {
  projectName: string;
  clientName?: string | null;
  analyzedAt: string;
  brief: ProjectBrief;
  deliverables: DeliverableItem[];
  questions: ClarificationQuestion[];
  onSaveBrief: (nextBrief: ProjectBrief) => void;
  onResetBrief: () => Promise<void>;
}

const ARRAY_SECTIONS: { key: keyof ProjectBrief; title: string }[] = [
  { key: 'project_objectives', title: '2. Project Objectives' },
  { key: 'confirmed_scope', title: '3. Confirmed Scope (Evidence-Verified)' },
  { key: 'functional_requirements', title: '4. Functional Requirements' },
  { key: 'non_functional_requirements', title: '5. Non-Functional Requirements' },
  { key: 'deliverables', title: '6. Deliverables' },
  { key: 'technical_constraints', title: '7. Technical Constraints' },
  { key: 'responsibilities', title: '9. Responsibilities' },
  { key: 'unresolved_decisions', title: '10. Unresolved Decisions' },
  { key: 'acceptance_criteria', title: '11. Acceptance Criteria' },
];

export function ProjectBriefEditor({
  projectName,
  clientName,
  analyzedAt,
  brief,
  deliverables,
  questions,
  onSaveBrief,
  onResetBrief,
}: ProjectBriefEditorProps) {
  const [draft, setDraft] = useState<ProjectBrief>(brief);
  const [editingMode, setEditingMode] = useState(false);
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState<'md' | 'pdf' | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    setDraft(brief);
  }, [brief]);

  const formatPlainBrief = (b: ProjectBrief) => {
    const fmtList = (arr: string[]) => (arr.length ? arr.map((x) => `- ${x}`).join('\n') : '- To be confirmed');
    return [
      `PROJECT BRIEF: ${projectName}`,
      clientName ? `Client: ${clientName}` : null,
      `Generated: ${new Date(analyzedAt).toLocaleString()}`,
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
  };

  const handleCopyBrief = async () => {
    try {
      await navigator.clipboard.writeText(formatPlainBrief(draft));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setExportError('Clipboard access failed in this browser context.');
    }
  };

  const handleSave = () => {
    onSaveBrief(draft);
    setEditingMode(false);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2200);
  };

  const handleExportMarkdown = async () => {
    setExportError(null);
    setIsExporting('md');
    try {
      const res = await api.exportMarkdown({
        project_name: projectName,
        client_name: clientName,
        analyzed_at: analyzedAt,
        brief: draft,
        deliverables,
        questions,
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

  const handleExportPdf = async () => {
    setExportError(null);
    setIsExporting('pdf');
    try {
      const { blob, filename } = await api.exportPdf({
        project_name: projectName,
        client_name: clientName,
        analyzed_at: analyzedAt,
        brief: draft,
        deliverables,
        questions,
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

  const updateArrayField = (key: keyof ProjectBrief, rawText: string) => {
    const items = rawText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    setDraft((prev) => ({ ...prev, [key]: items }));
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Editable Project Brief</h3>
          <p className="text-xs text-slate-500">
            Unconfirmed items remain explicitly marked &ldquo;To be confirmed&rdquo;.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!editingMode ? (
            <button
              type="button"
              onClick={() => setEditingMode(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit Brief
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Save className="h-3.5 w-3.5" />
              Save Changes
            </button>
          )}

          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>

          <button
            type="button"
            onClick={handleCopyBrief}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                Copied!
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy Brief
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleExportMarkdown}
            disabled={isExporting !== null}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <FileText className="h-3.5 w-3.5" />
            {isExporting === 'md' ? 'Exporting...' : 'Export .md'}
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            disabled={isExporting !== null}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            {isExporting === 'pdf' ? 'Exporting...' : 'Export PDF'}
          </button>
        </div>
      </div>

      {savedNotice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-medium text-emerald-800">
          Project brief changes saved to workspace state and local storage.
        </div>
      )}

      {exportError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-medium text-rose-800">
          {exportError}
        </div>
      )}

      {/* Brief Document */}
      <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        {/* 1. Overview */}
        <div>
          <h4 className="text-sm font-bold text-slate-900">1. Project Overview</h4>
          {editingMode ? (
            <textarea
              rows={3}
              value={draft.project_overview}
              onChange={(e) => setDraft((p) => ({ ...p, project_overview: e.target.value }))}
              className="mt-2 w-full rounded-lg border border-slate-300 p-3 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
            />
          ) : (
            <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{draft.project_overview}</p>
          )}
        </div>

        {/* 2–7, 9–11 */}
        {ARRAY_SECTIONS.slice(0, 6).map(({ key, title }) => {
          const items = (draft[key] as string[]) || [];
          return (
            <div key={key} className="border-t border-slate-100 pt-4">
              <h4 className="text-sm font-bold text-slate-900">{title}</h4>
              {editingMode ? (
                <textarea
                  rows={Math.max(3, items.length + 1)}
                  value={items.join('\n')}
                  onChange={(e) => updateArrayField(key, e.target.value)}
                  placeholder="One item per line"
                  className="mt-2 w-full rounded-lg border border-slate-300 p-3 font-mono text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                />
              ) : (
                <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-slate-700">
                  {items.length ? (
                    items.map((item, i) => (
                      <li
                        key={i}
                        className={
                          item.toLowerCase().includes('to be confirmed')
                            ? 'text-amber-800'
                            : 'text-slate-700'
                        }
                      >
                        {item}
                      </li>
                    ))
                  ) : (
                    <li className="text-amber-800">To be confirmed</li>
                  )}
                </ul>
              )}
            </div>
          );
        })}

        {/* 8. Timeline */}
        <div className="border-t border-slate-100 pt-4">
          <h4 className="text-sm font-bold text-slate-900">8. Timeline</h4>
          {editingMode ? (
            <input
              type="text"
              value={draft.timeline}
              onChange={(e) => setDraft((p) => ({ ...p, timeline: e.target.value }))}
              className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
            />
          ) : (
            <p
              className={`mt-1.5 text-sm ${
                draft.timeline.toLowerCase().includes('to be confirmed')
                  ? 'font-medium text-amber-800'
                  : 'text-slate-700'
              }`}
            >
              {draft.timeline || 'To be confirmed'}
            </p>
          )}
        </div>

        {/* 9, 10, 11 */}
        {ARRAY_SECTIONS.slice(6).map(({ key, title }) => {
          const items = (draft[key] as string[]) || [];
          return (
            <div key={key} className="border-t border-slate-100 pt-4">
              <h4 className="text-sm font-bold text-slate-900">{title}</h4>
              {editingMode ? (
                <textarea
                  rows={Math.max(3, items.length + 1)}
                  value={items.join('\n')}
                  onChange={(e) => updateArrayField(key, e.target.value)}
                  placeholder="One item per line"
                  className="mt-2 w-full rounded-lg border border-slate-300 p-3 font-mono text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                />
              ) : (
                <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-slate-700">
                  {items.length ? (
                    items.map((item, i) => (
                      <li
                        key={i}
                        className={
                          item.toLowerCase().includes('to be confirmed')
                            ? 'text-amber-800'
                            : 'text-slate-700'
                        }
                      >
                        {item}
                      </li>
                    ))
                  ) : (
                    <li className="text-amber-800">To be confirmed</li>
                  )}
                </ul>
              )}
            </div>
          );
        })}
      </div>

      <ConfirmDialog
        open={confirmReset}
        title="Reset project brief?"
        description="This will regenerate the brief from your current verified requirements and discard manual text edits."
        confirmLabel="Reset Brief"
        onConfirm={async () => {
          setConfirmReset(false);
          await onResetBrief();
          setEditingMode(false);
        }}
        onCancel={() => setConfirmReset(false)}
      />
    </div>
  );
}
