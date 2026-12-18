import {
  AlertCircle,
  AlertTriangle,
  ArrowDownToLine,
  Eraser,
  FileSearch,
  Languages,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { EXAMPLE_REQUESTS } from '../data/examples';
import type { InputDraft } from '../hooks/useLocalWorkspace';
import { useSpeechInput } from '../hooks/useSpeechInput';
import type { OutputLanguage } from '../types/analysis';
import { ConfirmDialog } from './ConfirmDialog';

interface InputWorkspaceProps {
  draft: InputDraft;
  onDraftChange: (next: InputDraft) => void;
  onAnalyze: (payload: {
    project_name: string;
    client_name?: string;
    raw_request: string;
    output_language: OutputLanguage;
  }) => void;
  isAnalyzing: boolean;
  errorMessage?: string | null;
  onRetry?: () => void;
  canRetry?: boolean;
  maxChars?: number;
}

interface FormValues {
  projectName: string;
  clientName: string;
  rawRequest: string;
  outputLanguage: OutputLanguage;
}

const LOADING_STAGES = [
  'Stage 1: Running Intake Processor & Language Detection...',
  'Stage 2–5: Extracting Requirements, Ambiguities & Contradictions...',
  'Stage 6: Running Deterministic Evidence Verification Engine...',
  'Stage 7–8: Building Verified Project Brief & Questions...',
];

const LANGUAGES: { value: OutputLanguage; label: string }[] = [
  { value: 'English', label: 'English' },
  { value: 'Hindi', label: 'Hindi (हिन्दी)' },
  { value: 'Kannada', label: 'Kannada (ಕನ್ನಡ)' },
  { value: 'Telugu', label: 'Telugu (తెలుగు)' },
];

export function InputWorkspace({
  draft,
  onDraftChange,
  onAnalyze,
  isAnalyzing,
  errorMessage,
  onRetry,
  canRetry = false,
  maxChars = 25000,
}: InputWorkspaceProps) {
  const [confirmClear, setConfirmClear] = useState(false);
  const [loadingStageIdx, setLoadingStageIdx] = useState(0);
  const [voiceLanguage, setVoiceLanguage] = useState<OutputLanguage>(
    draft.outputLanguage || 'English'
  );
  const [showVoicePanel, setShowVoicePanel] = useState(false);
  const [voiceAppliedNotice, setVoiceAppliedNotice] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    defaultValues: draft,
  });

  // Sync external draft resets (e.g. "New Project")
  useEffect(() => {
    reset(draft);
  }, [draft.projectName === '' && draft.rawRequest === '' ? 'empty' : 'active', reset]);

  const watchedValues = watch();
  const rawText = watchedValues.rawRequest || '';
  const selectedLanguage = watchedValues.outputLanguage || 'English';

  const wordCount = rawText.trim() ? rawText.trim().split(/\s+/).length : 0;
  const charCount = rawText.length;

  useEffect(() => {
    onDraftChange({
      projectName: watchedValues.projectName || '',
      clientName: watchedValues.clientName || '',
      rawRequest: watchedValues.rawRequest || '',
      outputLanguage: watchedValues.outputLanguage || 'English',
    });
  }, [
    watchedValues.projectName,
    watchedValues.clientName,
    watchedValues.rawRequest,
    watchedValues.outputLanguage,
    onDraftChange,
  ]);

  useEffect(() => {
    if (!isAnalyzing) {
      setLoadingStageIdx(0);
      return;
    }
    const timer = setInterval(() => {
      setLoadingStageIdx((prev) => (prev < LOADING_STAGES.length - 1 ? prev + 1 : prev));
    }, 1800);
    return () => clearInterval(timer);
  }, [isAnalyzing]);

  const speech = useSpeechInput(voiceLanguage);

  const applyExample = (exampleId: string) => {
    const ex = EXAMPLE_REQUESTS.find((item) => item.id === exampleId);
    if (!ex) return;
    setValue('projectName', ex.projectName, { shouldValidate: true });
    setValue('clientName', ex.clientName);
    setValue('rawRequest', ex.description, { shouldValidate: true });
    setValue('outputLanguage', ex.language);
    setVoiceLanguage(ex.language);
  };

  const handleClear = () => {
    setValue('projectName', '');
    setValue('clientName', '');
    setValue('rawRequest', '');
    setValue('outputLanguage', 'English');
    setVoiceLanguage('English');
    speech.discard();
    setVoiceAppliedNotice(null);
    setConfirmClear(false);
  };

  const applyTranscriptToRequest = (mode: 'append' | 'replace') => {
    const edited = speech.transcript.trim();
    if (!edited) return;
    if (mode === 'replace' || !rawText.trim()) {
      setValue('rawRequest', edited, { shouldValidate: true });
    } else {
      const sep = rawText.endsWith(' ') || rawText.endsWith('\n') ? '' : ' ';
      setValue('rawRequest', `${rawText}${sep}${edited}`, { shouldValidate: true });
    }
    setVoiceAppliedNotice(
      'Edited transcript applied to Client Request. Review or edit further below, then click Analyse Request when ready.'
    );
  };

  const onSubmit = (values: FormValues) => {
    onAnalyze({
      project_name: values.projectName.trim(),
      client_name: values.clientName.trim() || undefined,
      raw_request: values.rawRequest,
      output_language: values.outputLanguage,
    });
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        {/* Example Quick Loaders */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 pb-5">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Load an example:
          </span>
          {EXAMPLE_REQUESTS.map((ex) => (
            <button
              key={ex.id}
              type="button"
              onClick={() => applyExample(ex.id)}
              disabled={isAnalyzing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5 text-blue-600" />
              {ex.label}
            </button>
          ))}
        </div>

        {/* Main Form */}
        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-5" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="projectName" className="block text-sm font-semibold text-slate-800">
                Project Name <span className="text-rose-500">*</span>
              </label>
              <input
                id="projectName"
                type="text"
                placeholder="e.g., NovaMart Storefront"
                disabled={isAnalyzing}
                aria-invalid={Boolean(errors.projectName)}
                aria-describedby={errors.projectName ? 'projectName-error' : undefined}
                {...register('projectName', {
                  required: 'Please enter a project name.',
                  validate: (val) => val.trim().length > 0 || 'Please enter a project name.',
                  maxLength: { value: 150, message: 'Max 150 characters.' },
                })}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm transition placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-50"
              />
              {errors.projectName && (
                <p id="projectName-error" className="mt-1 text-xs font-medium text-rose-600">
                  {errors.projectName.message}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="clientName" className="block text-sm font-semibold text-slate-800">
                Client Name <span className="text-xs font-normal text-slate-400">(optional)</span>
              </label>
              <input
                id="clientName"
                type="text"
                placeholder="e.g., Acme Retail Ltd"
                disabled={isAnalyzing}
                {...register('clientName', {
                  maxLength: { value: 150, message: 'Max 150 characters.' },
                })}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm transition placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-50"
              />
            </div>

            <div>
              <label
                htmlFor="outputLanguage"
                className="flex items-center gap-1.5 text-sm font-semibold text-slate-800"
              >
                <Languages className="h-4 w-4 text-slate-500" />
                Output Language
              </label>
              <select
                id="outputLanguage"
                disabled={isAnalyzing}
                {...register('outputLanguage', {
                  onChange: (e) => setVoiceLanguage(e.target.value as OutputLanguage),
                })}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm transition focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-50"
              >
                {LANGUAGES.map((lang) => (
                  <option key={lang.value} value={lang.value}>
                    {lang.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {selectedLanguage !== 'English' && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-900">
              <strong>Multilingual Mode ({selectedLanguage}):</strong> Descriptions, brief sections,
              and clarification questions will be generated in {selectedLanguage}. Original client
              quotations are kept verbatim in the source language and verified deterministically
              against your original text.
            </div>
          )}

          {/* Multilingual Voice Input Panel */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <label htmlFor="voiceLanguage" className="text-xs font-semibold text-slate-700">
                  Voice Input Language:
                </label>
                <select
                  id="voiceLanguage"
                  value={voiceLanguage}
                  disabled={isAnalyzing || speech.isRecording}
                  onChange={(e) => setVoiceLanguage(e.target.value as OutputLanguage)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-60"
                >
                  {LANGUAGES.map((lang) => (
                    <option key={lang.value} value={lang.value}>
                      {lang.label}
                    </option>
                  ))}
                </select>
                <span className="text-[11px] text-slate-500">Locale: {speech.speechLocale}</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowVoicePanel(true);
                    if (speech.isRecording) {
                      speech.stop();
                    } else {
                      speech.start();
                    }
                  }}
                  disabled={isAnalyzing}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                    speech.isRecording
                      ? 'border-rose-300 bg-rose-50 text-rose-700'
                      : 'border-blue-200 bg-white text-blue-700 hover:bg-blue-50'
                  }`}
                >
                  {speech.isRecording ? (
                    <>
                      <MicOff className="h-3.5 w-3.5 animate-pulse" />
                      Stop Recording
                    </>
                  ) : (
                    <>
                      <Mic className="h-3.5 w-3.5" />
                      Start Voice Input
                    </>
                  )}
                </button>

                {!showVoicePanel && (
                  <button
                    type="button"
                    onClick={() => setShowVoicePanel(true)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
                  >
                    Open Transcript Box
                  </button>
                )}
              </div>
            </div>

            {!speech.supported && (
              <p className="mt-2 text-[11px] text-amber-800">
                Browser speech recognition is unavailable in this browser. Type or paste manually in
                the Client Request box below.
              </p>
            )}

            {speech.supported && (
              <p className="mt-1.5 text-[11px] text-slate-500">
                Uses your browser&apos;s Web Speech API. Support for English, Hindi, Kannada, and
                Telugu varies by browser/OS — always review and edit the transcript before applying.
              </p>
            )}

            {speech.isRecording && (
              <div
                role="status"
                aria-live="polite"
                className="mt-3 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
              >
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-600" />
                <span>
                  Recording in <strong>{voiceLanguage}</strong> ({speech.speechLocale})...{' '}
                  {speech.interimText ? (
                    <span className="italic text-rose-700">Interim: {speech.interimText}</span>
                  ) : (
                    'Speak clearly, then click Stop Recording.'
                  )}
                </span>
              </div>
            )}

            {speech.error && (
              <div
                role="alert"
                className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
              >
                <span>{speech.error}</span>
                <button
                  type="button"
                  onClick={speech.clearError}
                  className="shrink-0 font-semibold underline"
                >
                  Dismiss
                </button>
              </div>
            )}

            {speech.uncertaintyWarning && (
              <div className="mt-2 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                <span>{speech.uncertaintyWarning}</span>
              </div>
            )}

            {(showVoicePanel || speech.transcript || speech.isRecording) && (
              <div className="mt-3 space-y-2.5 rounded-lg border border-slate-200 bg-white p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="voiceTranscript" className="text-xs font-semibold text-slate-800">
                    Editable Voice Transcript
                  </label>
                  <span className="text-[11px] text-slate-500">
                    Edit mistakes here before applying (never auto-submitted)
                  </span>
                </div>

                <textarea
                  id="voiceTranscript"
                  rows={3}
                  value={speech.transcript}
                  onChange={(e) => speech.setTranscript(e.target.value)}
                  placeholder="Recognised speech will appear here so you can review and fix any words..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={speech.discard}
                    disabled={isAnalyzing || (!speech.transcript && !speech.isRecording)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Discard &amp; Record Again
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => applyTranscriptToRequest('append')}
                      disabled={isAnalyzing || !speech.transcript.trim()}
                      className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-40"
                    >
                      <ArrowDownToLine className="h-3.5 w-3.5" />
                      Append to Request
                    </button>
                    <button
                      type="button"
                      onClick={() => applyTranscriptToRequest('replace')}
                      disabled={isAnalyzing || !speech.transcript.trim()}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                    >
                      Set as Client Request
                    </button>
                  </div>
                </div>

                {voiceAppliedNotice && (
                  <p className="text-xs font-medium text-emerald-700">{voiceAppliedNotice}</p>
                )}
              </div>
            )}
          </div>

          {/* Client Request Textarea */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="rawRequest" className="block text-sm font-semibold text-slate-800">
                Client Request / Final Transcript <span className="text-rose-500">*</span>
              </label>

              <button
                type="button"
                onClick={() => {
                  if (rawText.trim() || watchedValues.projectName?.trim() || speech.transcript) {
                    setConfirmClear(true);
                  }
                }}
                disabled={isAnalyzing || (!rawText && !watchedValues.projectName && !speech.transcript)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-40"
              >
                <Eraser className="h-3.5 w-3.5" />
                Clear Input
              </button>
            </div>

            <textarea
              id="rawRequest"
              rows={7}
              disabled={isAnalyzing}
              aria-invalid={Boolean(errors.rawRequest)}
              aria-describedby={errors.rawRequest ? 'rawRequest-error' : 'rawRequest-hint'}
              placeholder="Type or paste the client email, chat messages, or apply your edited voice transcript above...&#10;&#10;Example: Build a modern e-commerce website with login, payment and an admin panel. Make it attractive and finish it quickly."
              {...register('rawRequest', {
                required: 'Please paste or dictate a client request to analyse.',
                validate: (val) =>
                  val.trim().length >= 5 || 'Please provide at least 5 characters.',
                maxLength: {
                  value: maxChars,
                  message: `Request exceeds maximum of ${maxChars.toLocaleString()} characters.`,
                },
              })}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm leading-relaxed text-slate-900 shadow-sm transition placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-50"
            />

            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <div>
                {errors.rawRequest ? (
                  <span id="rawRequest-error" className="font-medium text-rose-600">
                    {errors.rawRequest.message}
                  </span>
                ) : (
                  <span id="rawRequest-hint">
                    This exact final text is used for requirement extraction and deterministic
                    evidence verification.
                  </span>
                )}
              </div>
              <div className="tabular-nums font-medium">
                {wordCount} {wordCount === 1 ? 'word' : 'words'} &middot; {charCount.toLocaleString()}{' '}
                / {maxChars.toLocaleString()} chars
              </div>
            </div>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
            >
              <div className="flex items-start gap-3">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                <div>
                  <p className="font-semibold">Analysis Error</p>
                  <p className="mt-0.5 text-rose-800">{errorMessage}</p>
                </div>
              </div>
              {canRetry && onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Retry Request
                </button>
              )}
            </div>
          )}

          {isAnalyzing && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl border border-blue-200 bg-blue-50/80 px-4 py-4 text-sm text-blue-950"
            >
              <div className="flex items-center gap-3">
                <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
                <div>
                  <p className="font-semibold">Analysing client request with BriefReady AI...</p>
                  <p className="mt-0.5 text-xs text-blue-800">{LOADING_STAGES[loadingStageIdx]}</p>
                </div>
              </div>
              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-blue-200">
                <div
                  className="h-full rounded-full bg-blue-600 transition-all duration-500"
                  style={{ width: `${((loadingStageIdx + 1) / LOADING_STAGES.length) * 100}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
            <button
              type="submit"
              disabled={isAnalyzing}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Analysing Request...
                </>
              ) : (
                <>
                  <FileSearch className="h-4 w-4" />
                  Analyse Request
                </>
              )}
            </button>
          </div>
        </form>
      </section>

      <ConfirmDialog
        open={confirmClear}
        title="Clear workspace input?"
        description="This will remove the current project name, client request text, and any recorded transcript."
        confirmLabel="Clear Input"
        onConfirm={handleClear}
        onCancel={() => setConfirmClear(false)}
      />
    </div>
  );
}
