import { FileSearch, FolderClock } from 'lucide-react';
import { Link } from 'react-router-dom';

interface EmptyAnalysisStateProps {
  title: string;
  description: string;
  savedCount: number;
  onOpenHistory: () => void;
}

export function EmptyAnalysisState({
  title,
  description,
  savedCount,
  onOpenHistory,
}: EmptyAnalysisStateProps) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center shadow-sm">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
        <FileSearch className="h-6 w-6" />
      </div>
      <h2 className="mt-4 text-lg font-bold text-slate-900">{title}</h2>
      <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">{description}</p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Link
          to="/generate"
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
        >
          <FileSearch className="h-4 w-4" />
          Go to Brief Generator
        </Link>
        {savedCount > 0 && (
          <button
            type="button"
            onClick={onOpenHistory}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <FolderClock className="h-4 w-4" />
            Load Saved Brief ({savedCount})
          </button>
        )}
      </div>
    </div>
  );
}
