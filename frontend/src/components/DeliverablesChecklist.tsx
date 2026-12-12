import {
  Check,
  CheckSquare,
  Copy,
  Pencil,
  Plus,
  Square,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { DeliverableItem } from '../types/analysis';
import { ConfirmDialog } from './ConfirmDialog';
import { EvidenceVerificationBadge } from './StatusBadge';

interface DeliverablesChecklistProps {
  deliverables: DeliverableItem[];
  onChange: (next: DeliverableItem[]) => void;
}

export function DeliverablesChecklist({ deliverables, onChange }: DeliverablesChecklistProps) {
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const completedCount = deliverables.filter((d) => d.completed).length;
  const totalCount = deliverables.length;
  const progressPct = totalCount ? Math.round((completedCount / totalCount) * 100) : 0;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const nextItem: DeliverableItem = {
      id: `DEL-${String(deliverables.length + 1).padStart(3, '0')}`,
      title: newTitle.trim(),
      description: newDesc.trim() || 'Added manually by project team.',
      evidence: '',
      evidence_verified: false,
      completed: false,
    };
    onChange([...deliverables, nextItem]);
    setNewTitle('');
    setNewDesc('');
  };

  const toggleCompleted = (id: string) => {
    onChange(
      deliverables.map((d) => (d.id === id ? { ...d, completed: !d.completed } : d))
    );
  };

  const startEdit = (item: DeliverableItem) => {
    setEditingId(item.id);
    setEditTitle(item.title);
    setEditDesc(item.description);
  };

  const saveEdit = (id: string) => {
    onChange(
      deliverables.map((d) =>
        d.id === id
          ? {
              ...d,
              title: editTitle.trim() || d.title,
              description: editDesc.trim() || d.description,
            }
          : d
      )
    );
    setEditingId(null);
  };

  const handleCopyChecklist = async () => {
    const text = deliverables
      .map((d) => `- [${d.completed ? 'x' : ' '}] ${d.title}: ${d.description}`)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text || 'No deliverables listed.');
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures gracefully
    }
  };

  return (
    <div className="space-y-5">
      {/* Progress Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Deliverables Checklist</h3>
            <p className="text-xs text-slate-500">
              {completedCount} of {totalCount} deliverables completed ({progressPct}%) &middot; Saved locally
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyChecklist}
            disabled={totalCount === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                Copied Checklist!
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy Checklist
              </>
            )}
          </button>
        </div>

        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Add Deliverable Form */}
      <form
        onSubmit={handleAdd}
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="New deliverable title (e.g., Admin Dashboard UI)"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none sm:col-span-4"
          />
          <input
            type="text"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Description or acceptance detail"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none sm:col-span-6"
          />
          <button
            type="submit"
            disabled={!newTitle.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 sm:col-span-2"
          >
            <Plus className="h-4 w-4" />
            Add Item
          </button>
        </div>
      </form>

      {/* Checklist Items */}
      {deliverables.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          No deliverables extracted yet. Add one above to begin tracking project milestones.
        </div>
      ) : (
        <div className="space-y-3">
          {deliverables.map((item) => {
            const isEditing = editingId === item.id;
            return (
              <div
                key={item.id}
                className={`rounded-xl border bg-white p-4 shadow-sm transition ${
                  item.completed ? 'border-emerald-200 bg-emerald-50/30' : 'border-slate-200'
                }`}
              >
                {isEditing ? (
                  <div className="space-y-2.5">
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                    />
                    <input
                      type="text"
                      value={editDesc}
                      onChange={(e) => setEditDesc(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => saveEdit(item.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1 text-xs text-slate-600"
                      >
                        <X className="h-3.5 w-3.5" />
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => toggleCompleted(item.id)}
                        className="mt-0.5 text-slate-500 hover:text-blue-600"
                        aria-label={
                          item.completed
                            ? `Undo completion for ${item.title}`
                            : `Mark ${item.title} completed`
                        }
                      >
                        {item.completed ? (
                          <CheckSquare className="h-5 w-5 text-emerald-600" />
                        ) : (
                          <Square className="h-5 w-5" />
                        )}
                      </button>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-sm font-semibold ${
                              item.completed ? 'text-slate-500 line-through' : 'text-slate-900'
                            }`}
                          >
                            {item.title}
                          </span>
                          {item.evidence && (
                            <EvidenceVerificationBadge verified={item.evidence_verified} />
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-600">{item.description}</p>
                        {item.evidence && (
                          <p className="mt-1 text-[11px] italic text-slate-500">
                            Evidence: &ldquo;{item.evidence}&rdquo;
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => toggleCompleted(item.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                        title={item.completed ? 'Undo completion' : 'Mark completed'}
                      >
                        {item.completed ? (
                          <>
                            <Undo2 className="h-3.5 w-3.5" />
                            Undo
                          </>
                        ) : (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            Done
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                        aria-label={`Edit ${item.title}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteId(item.id)}
                        className="rounded-lg border border-slate-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        aria-label={`Delete ${item.title}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={deleteId !== null}
        title="Delete deliverable?"
        description="Are you sure you want to remove this deliverable from the checklist?"
        confirmLabel="Delete Item"
        onConfirm={() => {
          if (deleteId) {
            onChange(deliverables.filter((d) => d.id !== deleteId));
          }
          setDeleteId(null);
        }}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  );
}
