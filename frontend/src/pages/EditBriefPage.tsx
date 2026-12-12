import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DeliverablesChecklist } from '../components/DeliverablesChecklist';
import { EmptyAnalysisState } from '../components/EmptyAnalysisState';
import { ProjectBriefEditor } from '../components/ProjectBriefEditor';
import { api } from '../services/api';
import type { AnalyzeResponse, DeliverableItem, ProjectBrief } from '../types/analysis';

interface EditBriefPageProps {
  analysis: AnalyzeResponse | null;
  savedCount: number;
  onUpdateAnalysis: (updater: (current: AnalyzeResponse) => AnalyzeResponse) => void;
  onOpenHistory: () => void;
}

export function EditBriefPage({
  analysis,
  savedCount,
  onUpdateAnalysis,
  onOpenHistory,
}: EditBriefPageProps) {
  if (!analysis) {
    return (
      <EmptyAnalysisState
        title="No project brief to edit"
        description="Analyse a client request in the Brief Generator first, then edit the generated brief and deliverables checklist here."
        savedCount={savedCount}
        onOpenHistory={onOpenHistory}
      />
    );
  }

  const handleResetBrief = async () => {
    try {
      const nextBrief = await api.generateBrief({
        project_name: analysis.project_name,
        client_name: analysis.client_name,
        output_language: analysis.intake.output_language,
        requirements: analysis.requirements,
        ambiguities: analysis.ambiguities,
        missing_decisions: analysis.missing_decisions,
        contradictions: analysis.contradictions,
        deliverables: analysis.deliverables,
      });
      onUpdateAnalysis((curr) => ({ ...curr, brief: nextBrief }));
    } catch {
      // Ignore if backend unreachable
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">Edit Brief</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            {analysis.project_name}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Edit the 11-section project brief inline and manage your deliverables checklist. Changes
            save locally automatically.
          </p>
        </div>

        <Link
          to="/export"
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"
        >
          Go to Export
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-8 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <ProjectBriefEditor
            projectName={analysis.project_name}
            clientName={analysis.client_name}
            analyzedAt={analysis.analyzed_at}
            brief={analysis.brief}
            deliverables={analysis.deliverables}
            questions={analysis.questions}
            onSaveBrief={(nextBrief: ProjectBrief) =>
              onUpdateAnalysis((curr) => ({ ...curr, brief: nextBrief }))
            }
            onResetBrief={handleResetBrief}
          />
        </div>

        <div className="xl:col-span-5">
          <DeliverablesChecklist
            deliverables={analysis.deliverables}
            onChange={(nextDeliverables: DeliverableItem[]) =>
              onUpdateAnalysis((curr) => ({ ...curr, deliverables: nextDeliverables }))
            }
          />
        </div>
      </div>
    </div>
  );
}
