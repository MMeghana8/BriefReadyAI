import { Check, Pencil, Quote, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import type { PriorityLevel, RequirementCategory, RequirementItem } from '../types/analysis';
import { ConfirmDialog } from './ConfirmDialog';
import {
  EvidenceVerificationBadge,
  PriorityBadge,
  RequirementStatusBadge,
} from './StatusBadge';

interface RequirementCardProps {
  requirement: RequirementItem;
  onUpdate: (updated: RequirementItem) => void;
  onDelete: (id: string) => void;
}

const CATEGORIES: RequirementCategory[] = [
  'functional',
  'non_functional',
  'technical',
  'constraint',
  'deadline',
  'responsibility',
  'objective',
  'deliverable',
  'feature',
];

const PRIORITIES: PriorityLevel[] = ['high', 'medium', 'low'];

export function RequirementCard({ requirement, onUpdate, onDelete }: RequirementCardProps) {
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [title, setTitle] = useState(requirement.title);
  const [description, setDescription] = useState(requirement.description);
  const [category, setCategory] = useState<RequirementCategory>(requirement.category);
  const [priority, setPriority] = useState<PriorityLevel>(requirement.priority);
  const [evidence, setEvidence] = useState(requirement.evidence);

  const borderClass =
    requirement.status === 'confirmed'
      ? 'border-emerald-200'
      : requirement.status === 'unclear'
      ? 'border-amber-200'
      : 'border-slate-200';

  const handleSave = () => {
    onUpdate({
      ...requirement,
      title: title.trim() || requirement.title,
      description: description.trim() || requirement.description,
      category,
      priority,
      evidence: evidence.trim(),
    });
    setEditing(false);
  };

  const handleCancel = () => {
    setTitle(requirement.title);
    setDescription(requirement.description);
    setCategory(requirement.category);
    setPriority(requirement.priority);
    setEvidence(requirement.evidence);
    setEditing(false);
  };

  return (
    <>
      <div className={`rounded-xl border ${borderClass} bg-white p-5 shadow-sm transition hover:shadow-md`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
              {requirement.id}
            </span>
            <RequirementStatusBadge status={requirement.status} />
            {requirement.status !== 'missing' && (
              <EvidenceVerificationBadge verified={requirement.evidence_verified} />
            )}
            <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium capitalize text-slate-600">
              {requirement.category.replace('_', ' ')}
            </span>
            <PriorityBadge priority={requirement.priority} />
          </div>

          <div className="flex items-center gap-1">
            {!editing ? (
              <>
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  aria-label={`Edit ${requirement.id}`}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50"
                  aria-label={`Delete ${requirement.id}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleSave}
                  className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <Check className="h-3.5 w-3.5" />
                  Save
                </button>
                <button
                  type="button"
                  onClick={handleCancel}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  <X className="h-3.5 w-3.5" />
                  Cancel
                </button>
              </>
            )}
          </div>
        </div>

        {editing ? (
          <div className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-600">Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Description</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-600">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as RequirementCategory)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c.replace('_', ' ')}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">Priority</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                >
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">
                Original Evidence Quotation
              </label>
              <input
                type="text"
                value={evidence}
                onChange={(e) => setEvidence(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>
        ) : (
          <div className="mt-3">
            <h4 className="text-base font-semibold text-slate-900">{requirement.title}</h4>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">{requirement.description}</p>
          </div>
        )}

        {/* Evidence Block */}
        <div
          className={`mt-4 rounded-lg border px-3.5 py-2.5 text-xs ${
            requirement.evidence_verified
              ? 'border-emerald-200 bg-emerald-50/60 text-emerald-900'
              : requirement.status === 'missing'
              ? 'border-slate-200 bg-slate-50 text-slate-600'
              : 'border-rose-200 bg-rose-50/70 text-rose-900'
          }`}
        >
          <div className="flex items-start gap-2">
            <Quote className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-70" />
            <div className="min-w-0 flex-1">
              <span className="font-semibold">Original Evidence: </span>
              {requirement.evidence ? (
                <span className="italic">&ldquo;{requirement.evidence}&rdquo;</span>
              ) : (
                <span className="text-slate-500">None quoted in original request.</span>
              )}
              {requirement.verification_note && (
                <p className="mt-1 text-[11px] opacity-85">{requirement.verification_note}</p>
              )}
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title={`Delete requirement ${requirement.id}?`}
        description={`Are you sure you want to remove "${requirement.title}" from this analysis?`}
        confirmLabel="Delete Requirement"
        onConfirm={() => {
          setConfirmDelete(false);
          onDelete(requirement.id);
        }}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  );
}
