import { Check, Copy, Pencil, X } from 'lucide-react';
import { useState } from 'react';
import type { ClarificationQuestion, PriorityLevel } from '../types/analysis';
import { PriorityBadge } from './StatusBadge';

interface ClarificationQuestionsProps {
  questions: ClarificationQuestion[];
  onChange: (next: ClarificationQuestion[]) => void;
}

export function ClarificationQuestions({ questions, onChange }: ClarificationQuestionsProps) {
  const [filter, setFilter] = useState<'all' | PriorityLevel>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);

  const visible =
    filter === 'all' ? questions : questions.filter((q) => q.priority === filter);

  const copySingle = async (q: ClarificationQuestion) => {
    try {
      await navigator.clipboard.writeText(q.question);
      setCopiedId(q.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore
    }
  };

  const copyAll = async () => {
    const text = visible
      .map((q, idx) => `${idx + 1}. [${q.priority.toUpperCase()}] ${q.question}\n   Reason: ${q.reason}`)
      .join('\n\n');
    try {
      await navigator.clipboard.writeText(text || 'No clarification questions.');
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 2000);
    } catch {
      // Ignore
    }
  };

  const saveEdit = (id: string) => {
    onChange(
      questions.map((q) =>
        q.id === id ? { ...q, question: editText.trim() || q.question } : q
      )
    );
    setEditingId(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'high', 'medium', 'low'] as const).map((level) => (
            <button
              key={level}
              type="button"
              onClick={() => setFilter(level)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${
                filter === level
                  ? 'bg-blue-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {level === 'all' ? `All (${questions.length})` : `${level} Priority`}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={copyAll}
          disabled={visible.length === 0}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          {copiedAll ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-600" />
              Copied All Questions!
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              Copy All ({visible.length})
            </>
          )}
        </button>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          No clarification questions match this priority filter.
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((q) => {
            const isEditing = editingId === q.id;
            return (
              <div
                key={q.id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                      {q.id}
                    </span>
                    <PriorityBadge priority={q.priority} />
                    <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-600">
                      Related: {q.related_requirement}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {!isEditing && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(q.id);
                            setEditText(q.question);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => copySingle(q)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                        >
                          {copiedId === q.id ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              Copy
                            </>
                          )}
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {isEditing ? (
                  <div className="mt-3 space-y-2">
                    <textarea
                      rows={2}
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 p-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => saveEdit(q.id)}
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
                  <p className="mt-3 text-sm font-semibold text-slate-900">{q.question}</p>
                )}

                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  <span className="font-semibold text-slate-700">Reason: </span>
                  {q.reason}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
