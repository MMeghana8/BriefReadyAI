import { Calendar, FolderOpen, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import type { AnalyzeResponse } from '../types/analysis';
import { ConfirmDialog } from './ConfirmDialog';

interface SavedProjectsDrawerProps {
  open: boolean;
  projects: AnalyzeResponse[];
  activeId?: string;
  onSelect: (project: AnalyzeResponse) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

export function SavedProjectsDrawer({
  open,
  projects,
  activeId,
  onSelect,
  onDelete,
  onClose,
}: SavedProjectsDrawerProps) {
  const [deleteTarget, setDeleteTarget] = useState<AnalyzeResponse | null>(null);

  if (!open) return null;

  return (
    <>
      <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/40" role="dialog" aria-modal="true">
        <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Saved Project Briefs</h2>
              <p className="text-xs text-slate-500">Stored locally in your browser</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              aria-label="Close saved briefs"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-5">
            {projects.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
                No saved analyses yet. Analyse a client request to save it automatically.
              </div>
            ) : (
              projects.map((item) => {
                const isActive = item.analysis_id === activeId;
                return (
                  <div
                    key={item.analysis_id}
                    className={`rounded-xl border p-4 transition ${
                      isActive ? 'border-blue-500 bg-blue-50/40' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onSelect(item);
                          onClose();
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {item.project_name}
                        </p>
                        {item.client_name && (
                          <p className="text-xs text-slate-500">{item.client_name}</p>
                        )}
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3 w-3" />
                            {new Date(item.analyzed_at).toLocaleDateString()}
                          </span>
                          <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-medium text-emerald-700">
                            {item.summary.confirmed_count} confirmed
                          </span>
                          <span className="rounded bg-amber-50 px-1.5 py-0.5 font-medium text-amber-800">
                            {item.summary.unclear_count} unclear
                          </span>
                        </div>
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onSelect(item);
                            onClose();
                          }}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                          aria-label={`Open ${item.project_name}`}
                        >
                          <FolderOpen className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          className="rounded-lg border border-slate-200 p-1.5 text-rose-600 hover:bg-rose-50"
                          aria-label={`Delete ${item.project_name}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete saved brief?"
        description={`Remove "${deleteTarget?.project_name}" from local browser history?`}
        confirmLabel="Delete Brief"
        onConfirm={() => {
          if (deleteTarget) onDelete(deleteTarget.analysis_id);
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}
