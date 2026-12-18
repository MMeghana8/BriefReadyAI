import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  GitCompare,
  HelpCircle,
  MessageSquareMore,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ClarificationQuestions } from '../components/ClarificationQuestions';
import { EmptyAnalysisState } from '../components/EmptyAnalysisState';
import { RequirementCard } from '../components/RequirementCard';
import { EvidenceVerificationBadge, PriorityBadge } from '../components/StatusBadge';
import { api } from '../services/api';
import type {
  AnalysisSummary,
  AnalyzeResponse,
  ClarificationQuestion,
  RequirementItem,
} from '../types/analysis';

interface ResultsPageProps {
  analysis: AnalyzeResponse | null;
  savedCount: number;
  onUpdateAnalysis: (updater: (current: AnalyzeResponse) => AnalyzeResponse) => void;
  onOpenHistory: () => void;
}

function recomputeSummary(
  reqs: RequirementItem[],
  ambiguityCount: number,
  contradictionCount: number
): AnalysisSummary {
  return {
    total_requirements: reqs.length,
    confirmed_count: reqs.filter((r) => r.status === 'confirmed').length,
    unclear_count: reqs.filter((r) => r.status === 'unclear').length,
    missing_count: reqs.filter((r) => r.status === 'missing').length,
    ambiguity_count: ambiguityCount,
    contradiction_count: contradictionCount,
    verified_evidence_count: reqs.filter((r) => r.evidence_verified).length,
    unverified_evidence_count: reqs.filter(
      (r) => r.status !== 'missing' && !r.evidence_verified
    ).length,
  };
}

export function ResultsPage({
  analysis,
  savedCount,
  onUpdateAnalysis,
  onOpenHistory,
}: ResultsPageProps) {
  const [customQuote, setCustomQuote] = useState('');
  const [customCheckResult, setCustomCheckResult] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  if (!analysis) {
    return (
      <EmptyAnalysisState
        title="No analysis results yet"
        description="Run an analysis in the Brief Generator first to see all six verification and requirement engineering sections."
        savedCount={savedCount}
        onOpenHistory={onOpenHistory}
      />
    );
  }

  const confirmedReqs = analysis.requirements.filter((r) => r.status === 'confirmed');
  const unclearReqs = analysis.requirements.filter((r) => r.status === 'unclear');
  const missingReqs = analysis.requirements.filter((r) => r.status === 'missing');

  const handleUpdateRequirement = async (updated: RequirementItem) => {
    let verifiedItem = updated;
    try {
      const res = await api.verifyEvidence(analysis.intake.original_text, [
        { id: updated.id, title: updated.title, evidence: updated.evidence, status: updated.status },
      ]);
      const check = res.results[0];
      if (check) {
        verifiedItem = {
          ...updated,
          status: check.resulting_status,
          evidence_verified: check.evidence_verified,
          match_type: check.match_type,
          verification_note: check.verification_note,
        };
      }
    } catch {
      // Keep local edit if offline
    }

    onUpdateAnalysis((curr) => {
      const nextReqs = curr.requirements.map((r) => (r.id === verifiedItem.id ? verifiedItem : r));
      return {
        ...curr,
        requirements: nextReqs,
        summary: recomputeSummary(
          nextReqs,
          curr.ambiguities.length,
          curr.contradictions.length
        ),
      };
    });
  };

  const handleDeleteRequirement = (id: string) => {
    onUpdateAnalysis((curr) => {
      const nextReqs = curr.requirements.filter((r) => r.id !== id);
      return {
        ...curr,
        requirements: nextReqs,
        summary: recomputeSummary(
          nextReqs,
          curr.ambiguities.length,
          curr.contradictions.length
        ),
      };
    });
  };

  const handleReverifyAll = async () => {
    if (analysis.requirements.length === 0) return;
    setIsVerifying(true);
    try {
      const res = await api.verifyEvidence(
        analysis.intake.original_text,
        analysis.requirements.map((r) => ({
          id: r.id,
          title: r.title,
          evidence: r.evidence,
          status: r.status,
        }))
      );
      const map = new Map(res.results.map((item) => [item.id, item]));
      const nextReqs = analysis.requirements.map((req) => {
        const chk = map.get(req.id);
        if (!chk) return req;
        return {
          ...req,
          status: chk.resulting_status,
          evidence_verified: chk.evidence_verified,
          match_type: chk.match_type,
          verification_note: chk.verification_note,
        };
      });
      const syncedBrief = await api.generateBrief({
        project_name: analysis.project_name,
        client_name: analysis.client_name,
        output_language: analysis.intake.output_language,
        requirements: nextReqs,
        ambiguities: analysis.ambiguities,
        missing_decisions: analysis.missing_decisions,
        contradictions: analysis.contradictions,
        deliverables: analysis.deliverables,
      });
      onUpdateAnalysis((curr) => ({
        ...curr,
        requirements: nextReqs,
        brief: syncedBrief,
        summary: recomputeSummary(
          nextReqs,
          curr.ambiguities.length,
          curr.contradictions.length
        ),
      }));
    } finally {
      setIsVerifying(false);
    }
  };

  const handleCheckCustomQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customQuote.trim()) return;
    try {
      const res = await api.verifyEvidence(analysis.intake.original_text, [
        { id: 'CUSTOM', evidence: customQuote, status: 'confirmed' },
      ]);
      const r = res.results[0];
      setCustomCheckResult(
        r ? `${r.evidence_verified ? 'VERIFIED' : 'UNVERIFIED'}: ${r.verification_note}` : null
      );
    } catch (err) {
      setCustomCheckResult(err instanceof Error ? err.message : 'Verification failed.');
    }
  };

  const toggleContradictionStatus = (id: string) => {
    onUpdateAnalysis((curr) => ({
      ...curr,
      contradictions: curr.contradictions.map((c) =>
        c.id === id
          ? {
              ...c,
              resolution_status: c.resolution_status === 'unresolved' ? 'resolved' : 'unresolved',
            }
          : c
      ),
    }));
  };

  const sectionLinks = [
    { href: '#sec-confirmed', label: `1. Confirmed (${confirmedReqs.length})` },
    {
      href: '#sec-unclear',
      label: `2. Unclear & Ambiguities (${unclearReqs.length + analysis.ambiguities.length})`,
    },
    {
      href: '#sec-missing',
      label: `3. Missing Decisions (${analysis.missing_decisions.length + missingReqs.length})`,
    },
    { href: '#sec-contradictions', label: `4. Contradictions (${analysis.contradictions.length})` },
    { href: '#sec-verification', label: '5. Evidence Verification' },
    { href: '#sec-questions', label: `6. Client Questions (${analysis.questions.length})` },
  ];

  return (
    <div className="space-y-8">
      {/* Top Summary Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">
              Analysis Results
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
              {analysis.project_name}
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
              {analysis.client_name && (
                <span>
                  Client: <strong className="text-slate-700">{analysis.client_name}</strong>
                </span>
              )}
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" />
                {new Date(analysis.analyzed_at).toLocaleString()}
              </span>
              <span>
                Language: <strong className="text-slate-700">{analysis.intake.output_language}</strong>
              </span>
              <span>
                Model: <strong className="text-slate-700">{analysis.model_used}</strong>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/clarify"
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
            >
              Clarification Loop
            </Link>
            <Link
              to="/edit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"
            >
              Edit Brief &amp; Checklist
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {/* KPI Counters */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <p className="text-xs font-medium text-slate-500">Total Requirements</p>
            <p className="mt-1 tabular-nums text-2xl font-bold text-slate-900">
              {analysis.summary.total_requirements}
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
            <p className="text-xs font-medium text-emerald-800">Confirmed</p>
            <p className="mt-1 tabular-nums text-2xl font-bold text-emerald-700">
              {analysis.summary.confirmed_count}
            </p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
            <p className="text-xs font-medium text-amber-800">Unclear</p>
            <p className="mt-1 tabular-nums text-2xl font-bold text-amber-700">
              {analysis.summary.unclear_count}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <p className="text-xs font-medium text-slate-600">Missing Decisions</p>
            <p className="mt-1 tabular-nums text-2xl font-bold text-slate-800">
              {analysis.missing_decisions.length + analysis.summary.missing_count}
            </p>
          </div>
          <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5">
            <p className="text-xs font-medium text-rose-800">Contradictions</p>
            <p className="mt-1 tabular-nums text-2xl font-bold text-rose-700">
              {analysis.summary.contradiction_count}
            </p>
          </div>
        </div>

        {analysis.intake.multilingual_notice && (
          <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs text-blue-900">
            {analysis.intake.multilingual_notice}
          </div>
        )}

        {/* Section Quick-Jump Bar */}
        <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
          {sectionLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
            >
              {link.label}
            </a>
          ))}
        </div>
      </section>

      {/* SECTION 1: Confirmed Requirements */}
      <section id="sec-confirmed" className="scroll-mt-20 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            1. Confirmed Requirements ({confirmedReqs.length})
          </h2>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
            <ShieldCheck className="h-4 w-4" />
            Evidence-verified
          </span>
        </div>

        {confirmedReqs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
            No confirmed requirements passed deterministic evidence verification.
          </div>
        ) : (
          <div className="space-y-3">
            {confirmedReqs.map((req) => (
              <RequirementCard
                key={req.id}
                requirement={req}
                onUpdate={handleUpdateRequirement}
                onDelete={handleDeleteRequirement}
              />
            ))}
          </div>
        )}
      </section>

      {/* SECTION 2: Unclear Requirements & Ambiguities */}
      <section id="sec-unclear" className="scroll-mt-20 space-y-4">
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
          <AlertTriangle className="h-5 w-5 text-amber-600" />
          2. Unclear Requirements &amp; Ambiguities (
          {unclearReqs.length + analysis.ambiguities.length})
        </h2>

        {analysis.ambiguities.length > 0 && (
          <div className="space-y-3">
            {analysis.ambiguities.map((amb) => (
              <div
                key={amb.id}
                className={`rounded-xl border bg-white p-5 shadow-sm ${
                  amb.resolved ? 'border-emerald-200 bg-emerald-50/20' : 'border-amber-200'
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-amber-100 px-2 py-0.5 font-mono text-xs font-semibold text-amber-900">
                    {amb.id}
                  </span>
                  {amb.resolved ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Resolved via Clarification
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Vague Expression
                    </span>
                  )}
                  <EvidenceVerificationBadge verified={amb.evidence_verified} />
                </div>
                <p className="mt-2.5 text-base font-semibold text-slate-900">
                  &ldquo;{amb.statement}&rdquo;
                </p>
                <p className="mt-1 text-sm text-slate-600">{amb.reason}</p>
                {amb.resolution_evidence && (
                  <p className="mt-2 text-xs text-emerald-800">
                    <strong>Client Resolution:</strong> &ldquo;{amb.resolution_evidence}&rdquo;
                  </p>
                )}
                <div className="mt-3 rounded-lg border border-blue-100 bg-blue-50/70 px-3.5 py-2 text-xs text-blue-900">
                  <strong>Clarification Question: </strong>
                  {amb.question}
                </div>
              </div>
            ))}
          </div>
        )}

        {unclearReqs.length > 0 ? (
          <div className="space-y-3">
            {unclearReqs.map((req) => (
              <RequirementCard
                key={req.id}
                requirement={req}
                onUpdate={handleUpdateRequirement}
                onDelete={handleDeleteRequirement}
              />
            ))}
          </div>
        ) : (
          analysis.ambiguities.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
              No unclear requirements or vague expressions detected.
            </div>
          )
        )}
      </section>

      {/* SECTION 3: Missing Decisions */}
      <section id="sec-missing" className="scroll-mt-20 space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
          <HelpCircle className="h-5 w-5 text-slate-600" />
          3. Missing Decisions ({analysis.missing_decisions.length + missingReqs.length})
        </h2>

        {analysis.missing_decisions.length === 0 && missingReqs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
            No missing decisions identified.
          </div>
        ) : (
          <div className="space-y-3">
            {analysis.missing_decisions.map((miss) => (
              <div
                key={miss.id}
                className={`rounded-xl border bg-white p-5 shadow-sm ${
                  miss.resolved ? 'border-emerald-200 bg-emerald-50/20' : 'border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                    {miss.id}
                  </span>
                  {miss.resolved ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Resolved via Clarification
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                      <HelpCircle className="h-3.5 w-3.5" />
                      Missing Decision
                    </span>
                  )}
                  <PriorityBadge priority={miss.priority} />
                </div>
                <h3 className="mt-2.5 text-base font-semibold text-slate-900">{miss.title}</h3>
                <p className="mt-1 text-sm text-slate-600">{miss.reason}</p>
                {miss.resolution_evidence && (
                  <p className="mt-2 text-xs text-emerald-800">
                    <strong>Client Resolution:</strong> &ldquo;{miss.resolution_evidence}&rdquo;
                  </p>
                )}
                <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-800">
                  <strong>Suggested Question: </strong>
                  {miss.suggested_question}
                </div>
              </div>
            ))}
            {missingReqs.map((req) => (
              <RequirementCard
                key={req.id}
                requirement={req}
                onUpdate={handleUpdateRequirement}
                onDelete={handleDeleteRequirement}
              />
            ))}
          </div>
        )}
      </section>

      {/* SECTION 4: Contradictions */}
      <section id="sec-contradictions" className="scroll-mt-20 space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
          <GitCompare className="h-5 w-5 text-rose-600" />
          4. Contradictions ({analysis.contradictions.length})
        </h2>

        {analysis.contradictions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
            No contradictory statements detected in this client request.
          </div>
        ) : (
          <div className="space-y-3">
            {analysis.contradictions.map((con) => (
              <div
                key={con.id}
                className="rounded-xl border border-rose-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-rose-100 px-2 py-0.5 font-mono text-xs font-semibold text-rose-900">
                      {con.id}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        con.resolution_status === 'unresolved'
                          ? 'border border-rose-200 bg-rose-50 text-rose-800'
                          : 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                      }`}
                    >
                      <AlertOctagon className="h-3.5 w-3.5" />
                      {con.resolution_status === 'unresolved' ? 'UNRESOLVED' : 'RESOLVED'}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleContradictionStatus(con.id)}
                    className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Mark as {con.resolution_status === 'unresolved' ? 'Resolved' : 'Unresolved'}
                  </button>
                </div>

                <h3 className="mt-3 text-base font-semibold text-slate-900">{con.description}</h3>

                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="rounded-lg border border-rose-200 bg-rose-50/50 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-rose-900">Statement A</span>
                      <EvidenceVerificationBadge verified={con.evidence_a_verified} />
                    </div>
                    <p className="mt-1.5 text-xs italic text-slate-800">
                      &ldquo;{con.evidence_a}&rdquo;
                    </p>
                  </div>
                  <div className="rounded-lg border border-rose-200 bg-rose-50/50 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-rose-900">Statement B</span>
                      <EvidenceVerificationBadge verified={con.evidence_b_verified} />
                    </div>
                    <p className="mt-1.5 text-xs italic text-slate-800">
                      &ldquo;{con.evidence_b}&rdquo;
                    </p>
                  </div>
                </div>

                <div className="mt-3 rounded-lg border border-blue-100 bg-blue-50/70 px-3.5 py-2 text-xs text-blue-900">
                  <strong>Clarification Question: </strong>
                  {con.question}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* SECTION 5: Evidence Verification Engine */}
      <section id="sec-verification" className="scroll-mt-20 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <ShieldCheck className="h-5 w-5 text-blue-600" />
              5. Evidence Verification Engine
            </h2>
            <p className="text-xs text-slate-600">
              Deterministic quotation check against original input ({analysis.summary.verified_evidence_count}{' '}
              verified, {analysis.summary.unverified_evidence_count} unverified).
            </p>
          </div>
          <div className="flex items-center gap-2">
            {analysis.summary.unverified_evidence_count > 0 && (
              <span className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-800">
                <ShieldAlert className="h-3.5 w-3.5" />
                {analysis.summary.unverified_evidence_count} Rejected
              </span>
            )}
            <button
              type="button"
              onClick={handleReverifyAll}
              disabled={isVerifying}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isVerifying ? 'animate-spin' : ''}`} />
              Re-verify &amp; Sync Brief
            </button>
          </div>
        </div>

        <form
          onSubmit={handleCheckCustomQuote}
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          <label htmlFor="customQuoteInput" className="block text-xs font-bold text-slate-800">
            Verify Any Quotation Against Original Request
          </label>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <input
              id="customQuoteInput"
              type="text"
              value={customQuote}
              onChange={(e) => setCustomQuote(e.target.value)}
              placeholder="Paste a phrase to test exact verification..."
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Verify Quotation
            </button>
          </div>
          {customCheckResult && (
            <p className="mt-2 text-xs font-medium text-slate-700">{customCheckResult}</p>
          )}
        </form>

        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold text-slate-700">
              <tr>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Requirement</th>
                <th className="px-4 py-3">Quoted Evidence</th>
                <th className="px-4 py-3">Match</th>
                <th className="px-4 py-3">Verification</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {analysis.requirements.map((req) => (
                <tr key={req.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-mono font-semibold text-slate-700">{req.id}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">{req.title}</td>
                  <td className="max-w-xs px-4 py-3 italic text-slate-600">
                    {req.evidence ? `"${req.evidence}"` : '—'}
                  </td>
                  <td className="px-4 py-3 capitalize text-slate-600">{req.match_type}</td>
                  <td className="px-4 py-3">
                    <EvidenceVerificationBadge verified={req.evidence_verified} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* SECTION 6: Client Clarification Questions */}
      <section id="sec-questions" className="scroll-mt-20 space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
          <MessageSquareMore className="h-5 w-5 text-indigo-600" />
          6. Client Clarification Questions ({analysis.questions.length})
        </h2>

        <ClarificationQuestions
          questions={analysis.questions}
          onChange={(nextQuestions: ClarificationQuestion[]) =>
            onUpdateAnalysis((curr) => ({ ...curr, questions: nextQuestions }))
          }
        />
      </section>

      {/* Bottom Next Step CTA */}
      <div className="flex justify-end border-t border-slate-200 pt-5">
        <Link
          to="/edit"
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
        >
          Proceed to Edit Brief &amp; Checklist
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}
