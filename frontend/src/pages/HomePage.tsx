import {
  ArrowRight,
  CheckCircle2,
  Download,
  FileSearch,
  GitCompare,
  PenLine,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type { AnalyzeResponse } from '../types/analysis';

interface HomePageProps {
  activeAnalysis: AnalyzeResponse | null;
}

export function HomePage({ activeAnalysis }: HomePageProps) {
  return (
    <div className="space-y-10">
      {/* Hero Section */}
      <section className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm sm:p-12">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
            <ShieldCheck className="h-3.5 w-3.5" />
            AI Requirement Engineering with Deterministic Evidence Verification
          </div>

          <h1 className="mt-5 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            BriefReady AI
          </h1>
          <p className="mt-2 text-lg font-medium text-blue-700">
            From Vague Ideas to Verified Project Briefs.
          </p>

          <p className="mt-4 text-base leading-relaxed text-slate-600">
            Clients often send informal, incomplete, or contradictory requests. BriefReady AI turns
            raw project messages into structured, editable, evidence-backed project briefs—rejecting
            AI assumptions that cannot be verified verbatim against the client&apos;s own words.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              to="/generate"
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
            >
              <Sparkles className="h-4 w-4" />
              Start Brief Generator
              <ArrowRight className="h-4 w-4" />
            </Link>

            {activeAnalysis && (
              <Link
                to="/results"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Open Current Analysis ({activeAnalysis.project_name})
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Simple 4-Step Workflow */}
      <section aria-labelledby="workflow-heading" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 id="workflow-heading" className="text-lg font-bold text-slate-900">
            Simple 4-Step Workflow
          </h2>
          <span className="text-xs font-medium text-slate-500">No account required</span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <FileSearch className="h-5 w-5" />
            </div>
            <h3 className="mt-3 text-sm font-bold text-slate-900">1. Brief Generator</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Paste or dictate the client&apos;s raw request, pick an output language, and run AI
              analysis.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h3 className="mt-3 text-sm font-bold text-slate-900">2. Analysis Results</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Review all 6 sections: confirmed scope, ambiguities, missing decisions,
              contradictions, evidence checks, and client questions.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <PenLine className="h-5 w-5" />
            </div>
            <h3 className="mt-3 text-sm font-bold text-slate-900">3. Edit Brief</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Refine the 11-section project brief inline and manage your interactive deliverables
              checklist.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <Download className="h-5 w-5" />
            </div>
            <h3 className="mt-3 text-sm font-bold text-slate-900">4. Export</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Copy the verified brief, checklist, or clarification questions, or download as Markdown
              or PDF.
            </p>
          </div>
        </div>
      </section>

      {/* Core Differentiator Highlights */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-emerald-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            Zero Hallucinated Requirements
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-emerald-900/80">
            Confirmed items require verbatim quotations checked deterministically in Python—not by
            another LLM.
          </p>
        </div>

        <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-rose-900">
            <GitCompare className="h-4 w-4 text-rose-600" />
            Flags Conflicts Without Guessing
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-rose-900/80">
            Contradicting timelines, budgets, or page counts stay unresolved with both statements
            quoted side-by-side.
          </p>
        </div>

        <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-blue-900">
            <Sparkles className="h-4 w-4 text-blue-600" />
            Multilingual &amp; Voice Ready
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-blue-900/80">
            Supports English, Kannada, Telugu, and Hindi while verifying quotations against the
            exact source text.
          </p>
        </div>
      </section>
    </div>
  );
}
