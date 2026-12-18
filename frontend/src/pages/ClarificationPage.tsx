import {
  AlertCircle,
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  GitCommitHorizontal,
  HelpCircle,
  History,
  Loader2,
  MessageSquarePlus,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { EmptyAnalysisState } from '../components/EmptyAnalysisState';
import { EvidenceVerificationBadge } from '../components/StatusBadge';
import { ApiError } from '../services/api';
import type { AnalyzeResponse, ChangeLogEntry, ReplyMatchOutcome } from '../types/analysis';

interface ClarificationPageProps {
  analysis: AnalyzeResponse | null;
  savedCount: number;
  isClarifying: boolean;
  clarifyError?: string | null;
  onSubmitReply: (clientReply: string) => Promise<void>;
  onOpenHistory: () => void;
}

const OUTCOME_BADGE: Record<ReplyMatchOutcome, { label: string; classes: string }> = {
  answered_completely: {
    label: 'Answered Completely',
    classes: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  },
  answered_partially: {
    label: 'Answered Partially',
    classes: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  unanswered: {
    label: 'Unanswered',
    classes: 'border-slate-200 bg-slate-100 text-slate-700',
  },
  conflict: {
    label: 'Conflict Flagged',
    classes: 'border-rose-200 bg-rose-50 text-rose-800',
  },
  new_requirement: {
    label: 'New Requirement',
    classes: 'border-blue-200 bg-blue-50 text-blue-800',
  },
};

export function ClarificationPage({
  analysis,
  savedCount,
  isClarifying,
  clarifyError,
  onSubmitReply,
  onOpenHistory,
}: ClarificationPageProps) {
  const [replyText, setReplyText] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  if (!analysis) {
    return (
      <EmptyAnalysisState
        title="No active project for clarification"
        description="Analyse an initial client request in the Brief Generator first, then bring the client's follow-up reply here to update requirements and track changes."
        savedCount={savedCount}
        onOpenHistory={onOpenHistory}
      />
    );
  }

  const confirmedReqs = analysis.requirements.filter((r) => r.status === 'confirmed');
  const pendingUnclearReqs = analysis.requirements.filter((r) => r.status === 'unclear');
  const pendingAmbiguities = analysis.ambiguities.filter((a) => !a.resolved);
  const pendingMissing = analysis.missing_decisions.filter((m) => !m.resolved);
  const pendingMissingReqs = analysis.requirements.filter((r) => r.status === 'missing');
  const pendingContradictions = analysis.contradictions.filter(
    (c) => c.resolution_status === 'unresolved'
  );
  const changeLog: ChangeLogEntry[] = analysis.change_log ?? [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    setSuccessNotice(null);

    const trimmed = replyText.trim();
    if (!trimmed) {
      setValidationError('Please paste or type the client reply before submitting.');
      return;
    }
    if (trimmed.length < 3) {
      setValidationError('Client reply is too short (minimum 3 characters).');
      return;
    }

    try {
      await onSubmitReply(replyText);
      setReplyText('');
      setSuccessNotice(
        'Client reply analysed! Verified updates were applied and the brief, deliverables checklist, and remaining questions have been regenerated.'
      );
    } catch (err) {
      // Preserve user reply text on failure!
      if (err instanceof ApiError) {
        setValidationError(null);
      }
    }
  };

  const insertSampleReply = () => {
    setValidationError(null);
    setReplyText(
      'We want a clean minimalist blue-and-white visual design inspired by Stripe. For payments, integrate Razorpay with UPI and cards. Target launch is 30 July 2027. Also make sure the site includes 6 pages total.'
    );
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">
            Clarification Loop
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            {analysis.project_name} &mdash; Client Follow-Up
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Paste the client&apos;s reply below. BriefReady AI matches answers against pending
            items, verifies quotations deterministically against the reply, preserves earlier
            confirmed scope, and logs every change.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            to="/results"
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            View Analysis Results
          </Link>
          <Link
            to="/edit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            Open Updated Brief
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Original Request + Current Requirements Snapshot */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Original Request & Current Pending Items */}
        <div className="space-y-5 lg:col-span-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-bold text-slate-900">Original Client Request</h2>
            <blockquote className="mt-2.5 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-700">
              {analysis.intake.original_text}
            </blockquote>
          </section>

          <section className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Current Confirmed ({confirmedReqs.length})
              </h2>
              <span className="text-[11px] font-medium text-emerald-700">
                Protected from silent overwrite
              </span>
            </div>
            {confirmedReqs.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">No confirmed requirements yet.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {confirmedReqs.map((r) => (
                  <li
                    key={r.id}
                    className="rounded-lg border border-emerald-100 bg-emerald-50/40 px-3 py-2 text-xs"
                  >
                    <span className="font-mono font-semibold text-emerald-800">{r.id}</span>{' '}
                    <span className="font-semibold text-slate-900">{r.title}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <h2 className="text-sm font-bold text-slate-900">Pending Items Awaiting Reply</h2>

            {/* Pending Unclear */}
            <div>
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-800">
                <AlertTriangle className="h-3.5 w-3.5" />
                Pending Unclear ({pendingUnclearReqs.length + pendingAmbiguities.length})
              </h3>
              {pendingUnclearReqs.length + pendingAmbiguities.length === 0 ? (
                <p className="mt-1 text-xs text-slate-500">None pending.</p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {pendingUnclearReqs.map((r) => (
                    <li
                      key={r.id}
                      className="rounded-lg border border-amber-200 bg-amber-50/50 px-3 py-2 text-xs text-slate-800"
                    >
                      <span className="font-mono font-semibold text-amber-900">{r.id}</span>:{' '}
                      <strong>{r.title}</strong>
                    </li>
                  ))}
                  {pendingAmbiguities.map((a) => (
                    <li
                      key={a.id}
                      className="rounded-lg border border-amber-200 bg-amber-50/50 px-3 py-2 text-xs text-slate-800"
                    >
                      <span className="font-mono font-semibold text-amber-900">{a.id}</span>:{' '}
                      &ldquo;{a.statement}&rdquo;
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Pending Missing */}
            <div>
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
                <HelpCircle className="h-3.5 w-3.5" />
                Pending Missing ({pendingMissing.length + pendingMissingReqs.length})
              </h3>
              {pendingMissing.length + pendingMissingReqs.length === 0 ? (
                <p className="mt-1 text-xs text-slate-500">None pending.</p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {pendingMissing.map((m) => (
                    <li
                      key={m.id}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800"
                    >
                      <span className="font-mono font-semibold text-slate-700">{m.id}</span>:{' '}
                      <strong>{m.title}</strong>
                    </li>
                  ))}
                  {pendingMissingReqs.map((r) => (
                    <li
                      key={r.id}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800"
                    >
                      <span className="font-mono font-semibold text-slate-700">{r.id}</span>:{' '}
                      <strong>{r.title}</strong>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Pending Contradictions */}
            <div>
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-rose-800">
                <AlertOctagon className="h-3.5 w-3.5" />
                Pending Contradictions ({pendingContradictions.length})
              </h3>
              {pendingContradictions.length === 0 ? (
                <p className="mt-1 text-xs text-slate-500">No unresolved contradictions.</p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {pendingContradictions.map((c) => (
                    <li
                      key={c.id}
                      className="rounded-lg border border-rose-200 bg-rose-50/50 px-3 py-2 text-xs text-slate-800"
                    >
                      <span className="font-mono font-semibold text-rose-900">{c.id}</span>:{' '}
                      {c.description}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>

        {/* Right: Reply Form & Change History */}
        <div className="space-y-6 lg:col-span-7">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <MessageSquarePlus className="h-5 w-5 text-blue-600" />
                Paste Client Reply
              </h2>
              <button
                type="button"
                onClick={insertSampleReply}
                disabled={isClarifying}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5 text-blue-600" />
                Load Example Reply
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
              <div>
                <label htmlFor="clientReply" className="block text-xs font-semibold text-slate-700">
                  Client&apos;s Response (no need to repeat the original request)
                </label>
                <textarea
                  id="clientReply"
                  rows={6}
                  disabled={isClarifying}
                  value={replyText}
                  onChange={(e) => {
                    setReplyText(e.target.value);
                    if (validationError) setValidationError(null);
                  }}
                  aria-invalid={Boolean(validationError)}
                  aria-describedby={validationError ? 'reply-validation-error' : undefined}
                  placeholder="Paste what the client replied via email, WhatsApp, or call notes..."
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm leading-relaxed text-slate-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-50"
                />
                {validationError && (
                  <p
                    id="reply-validation-error"
                    className="mt-1.5 text-xs font-semibold text-rose-600"
                  >
                    {validationError}
                  </p>
                )}
              </div>

              {clarifyError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <div>
                    <p className="font-semibold">Clarification Analysis Failed</p>
                    <p className="mt-0.5 text-rose-800">{clarifyError}</p>
                  </div>
                </div>
              )}

              {successNotice && (
                <div
                  role="status"
                  className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900"
                >
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <p>{successNotice}</p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-[11px] text-slate-500">
                  New decisions require verbatim evidence inside this reply.
                </span>
                <button
                  type="submit"
                  disabled={isClarifying}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:opacity-60"
                >
                  {isClarifying ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Analysing Reply...
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" />
                      Analyse Reply
                    </>
                  )}
                </button>
              </div>
            </form>
          </section>

          {/* Change History Log */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <History className="h-5 w-5 text-indigo-600" />
                Change History ({changeLog.length})
              </h2>
              <span className="text-[11px] text-slate-500">
                Saved locally in browser storage
              </span>
            </div>

            {changeLog.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
                No clarification changes recorded yet. Submit a client reply above to start tracking
                before-and-after requirement updates.
              </div>
            ) : (
              <ol className="mt-4 space-y-3">
                {changeLog
                  .slice()
                  .reverse()
                  .map((entry) => {
                    const badge = OUTCOME_BADGE[entry.match_outcome];
                    return (
                      <li
                        key={entry.id}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded bg-slate-200 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-800">
                              {entry.id} &rarr; {entry.target_id}
                            </span>
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badge.classes}`}
                            >
                              {badge.label}
                            </span>
                            <EvidenceVerificationBadge verified={entry.evidence_verified} />
                          </div>
                          <time className="text-[11px] text-slate-500">
                            {new Date(entry.timestamp).toLocaleString()}
                          </time>
                        </div>

                        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
                          <span className="rounded bg-white px-2 py-0.5 font-medium text-slate-600 line-through">
                            {entry.previous_title} ({entry.previous_status})
                          </span>
                          <GitCommitHorizontal className="h-4 w-4 text-slate-400" />
                          <span className="rounded bg-white px-2 py-0.5 font-semibold text-slate-900">
                            {entry.updated_title} ({entry.new_status})
                          </span>
                        </div>

                        {entry.evidence && (
                          <p className="mt-2 text-xs italic text-slate-700">
                            Client quote: &ldquo;{entry.evidence}&rdquo;
                          </p>
                        )}
                        {entry.note && (
                          <p className="mt-1 text-[11px] text-slate-600">{entry.note}</p>
                        )}
                      </li>
                    );
                  })}
              </ol>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
