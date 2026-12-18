import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../services/api';

export function ReliabilityPage() {
  const evalQuery = useQuery({
    queryKey: ['evaluation'],
    queryFn: api.getEvaluationReport,
  });

  if (evalQuery.isLoading) {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-600 shadow-sm">
        <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
        Loading measured evaluation report...
      </div>
    );
  }

  if (evalQuery.error || !evalQuery.data) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-900">
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <div>
            <h1 className="font-bold">Evaluation Report Unavailable</h1>
            <p className="mt-1 text-rose-800">
              {evalQuery.error instanceof Error
                ? evalQuery.error.message
                : 'Run the Python evaluation script on the backend to generate latest_report.json.'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  const report = evalQuery.data;
  const categories: Array<{ key: keyof typeof report.metrics; label: string }> = [
    { key: 'confirmed', label: 'Confirmed Requirements' },
    { key: 'unclear', label: 'Unclear & Ambiguities' },
    { key: 'missing', label: 'Missing Decisions' },
    { key: 'contradictions', label: 'Contradictions' },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">
            Reliability &amp; Evaluation
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Pipeline Evaluation Report
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Genuinely measured metrics on {report.dataset_size} manually labelled client requests (
            {report.successful_runs} succeeded, {report.failed_runs} failed) using{' '}
            <strong>{report.model_used}</strong>.
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800">
          <ShieldCheck className="h-4 w-4 text-emerald-600" />
          Unsupported Quotes Rejected: {report.unsupported_quotes_rejected}/
          {report.unsupported_quotes_tested} (
          {Math.round(report.unsupported_quote_rejection_rate * 100)}%)
        </span>
      </div>

      {/* Category Metrics Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {categories.map(({ key, label }) => {
          const m = report.metrics[key];
          return (
            <div key={key} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {label}
                </h2>
                <BarChart3 className="h-4 w-4 text-blue-600" />
              </div>
              <p className="mt-2 tabular-nums text-2xl font-bold text-slate-900">
                F1: {(m.f1 * 100).toFixed(1)}%
              </p>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-600 tabular-nums">
                <span>Precision: {(m.precision * 100).toFixed(1)}%</span>
                <span>Recall: {(m.recall * 100).toFixed(1)}%</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                TP: {m.tp} &middot; FP: {m.fp} &middot; FN: {m.fn}
              </p>
            </div>
          );
        })}
      </div>

      {/* Per-case Table */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-bold text-slate-900">
            Per-Case Evaluation Results ({report.per_case.length} cases)
          </h2>
          <p className="text-xs text-slate-500">
            Generated: {new Date(report.generated_at).toLocaleString()}
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold text-slate-700">
              <tr>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Case</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Language</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Confirmed F1</th>
                <th className="px-4 py-3">Unclear F1</th>
                <th className="px-4 py-3">Missing F1</th>
                <th className="px-4 py-3">Contradiction F1</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {report.per_case.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-mono font-semibold text-slate-700">{row.id}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">{row.title}</td>
                  <td className="px-4 py-3 capitalize text-slate-600">{row.category}</td>
                  <td className="px-4 py-3 text-slate-600">{row.language}</td>
                  <td className="px-4 py-3">
                    {row.status === 'ok' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3 w-3" /> OK
                      </span>
                    ) : (
                      <span
                        title={row.error || 'Error'}
                        className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 font-semibold text-rose-700"
                      >
                        Error
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 tabular-nums">{(row.confirmed_f1 * 100).toFixed(0)}%</td>
                  <td className="px-4 py-3 tabular-nums">{(row.unclear_f1 * 100).toFixed(0)}%</td>
                  <td className="px-4 py-3 tabular-nums">{(row.missing_f1 * 100).toFixed(0)}%</td>
                  <td className="px-4 py-3 tabular-nums">
                    {(row.contradiction_f1 * 100).toFixed(0)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
