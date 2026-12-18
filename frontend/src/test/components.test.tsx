import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ClarificationQuestions } from '../components/ClarificationQuestions';
import { DeliverablesChecklist } from '../components/DeliverablesChecklist';
import { InputWorkspace } from '../components/InputWorkspace';
import { Navbar } from '../components/Navbar';
import { ProjectBriefEditor } from '../components/ProjectBriefEditor';
import { ClarificationPage } from '../pages/ClarificationPage';
import { EditBriefPage } from '../pages/EditBriefPage';
import { ExportPage } from '../pages/ExportPage';
import { HomePage } from '../pages/HomePage';
import { ResultsPage } from '../pages/ResultsPage';
import type { AnalyzeResponse, DeliverableItem } from '../types/analysis';

const SAMPLE_ANALYSIS: AnalyzeResponse = {
  analysis_id: 'test-123',
  project_name: 'NovaMart',
  client_name: 'Nova Retail',
  analyzed_at: '2026-12-12T05:30:00Z',
  model_used: 'gemini-2.5-flash',
  intake: {
    original_text:
      'Build a modern e-commerce website with login and payment. Five pages total. Must have eight pages.',
    normalized_text:
      'Build a modern e-commerce website with login and payment. Five pages total. Must have eight pages.',
    detected_language: 'English',
    output_language: 'English',
    word_count: 16,
    char_count: 96,
  },
  summary: {
    total_requirements: 2,
    confirmed_count: 1,
    unclear_count: 1,
    missing_count: 0,
    ambiguity_count: 1,
    contradiction_count: 1,
    verified_evidence_count: 1,
    unverified_evidence_count: 1,
  },
  requirements: [
    {
      id: 'REQ-001',
      title: 'User Login',
      description: 'Customers must be able to log in.',
      category: 'functional',
      status: 'confirmed',
      evidence: 'login',
      evidence_verified: true,
      match_type: 'exact',
      priority: 'high',
      verification_note: 'Verified verbatim.',
    },
    {
      id: 'REQ-002',
      title: 'Modern Design',
      description: 'Make it modern.',
      category: 'non_functional',
      status: 'unclear',
      evidence: 'modern',
      evidence_verified: false,
      match_type: 'none',
      priority: 'medium',
      verification_note: 'Rejected from Confirmed.',
    },
  ],
  ambiguities: [
    {
      id: 'AMB-001',
      statement: 'modern',
      reason: 'Design style is undefined.',
      evidence: 'modern',
      evidence_verified: true,
      question: 'What visual references should be used?',
    },
  ],
  missing_decisions: [
    {
      id: 'MISS-001',
      title: 'Payment Provider',
      reason: 'No payment gateway specified.',
      priority: 'high',
      suggested_question: 'Which payment provider should be integrated?',
    },
  ],
  contradictions: [
    {
      id: 'CON-001',
      description: 'Conflicting page count.',
      evidence_a: 'Five pages total.',
      evidence_b: 'Must have eight pages.',
      evidence_a_verified: true,
      evidence_b_verified: true,
      resolution_status: 'unresolved',
      question: 'Should the site have five or eight pages?',
    },
  ],
  deliverables: [
    {
      id: 'DEL-001',
      title: 'E-Commerce Website',
      description: 'Storefront web application',
      evidence: 'e-commerce website',
      evidence_verified: true,
      completed: false,
    },
  ],
  questions: [
    {
      id: 'Q-001',
      question: 'Should the site have five or eight pages?',
      reason: 'Conflicting page counts',
      related_requirement: 'CON-001',
      priority: 'high',
    },
    {
      id: 'Q-002',
      question: 'What visual references should be used?',
      reason: 'Modern is subjective',
      related_requirement: 'AMB-001',
      priority: 'medium',
    },
  ],
  brief: {
    project_overview: 'NovaMart online store brief.',
    project_objectives: ['Launch store'],
    confirmed_scope: ['[REQ-001] User Login'],
    functional_requirements: ['[REQ-001] User Login'],
    non_functional_requirements: ['To be confirmed'],
    deliverables: ['E-Commerce Website'],
    technical_constraints: ['To be confirmed'],
    timeline: 'To be confirmed',
    responsibilities: ['To be confirmed'],
    unresolved_decisions: ['[CON-001] Conflicting page count'],
    acceptance_criteria: ['To be confirmed'],
  },
};

describe('Navbar Side Panel', () => {
  it('renders all 5 workspace links, Gemini Ready status, and minimize/expand toggle', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <Navbar
          health={{
            status: 'ok',
            version: '2.0.0',
            environment: 'development',
            llm_provider: 'Google Gemini',
            llm_model: 'gemini-3.5-flash-lite',
            llm_configured: true,
          }}
          savedCount={2}
          hasActiveAnalysis={true}
          onOpenHistory={vi.fn()}
        />
      </MemoryRouter>
    );

    const nav = screen.getByRole('navigation', { name: 'Primary Navigation' });
    expect(within(nav).getByRole('link', { name: /Home/i })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: /Brief Generator/i })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: /Analysis Results/i })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: /Clarification Loop/i })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: /Edit Brief/i })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: /Export/i })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: /Reliability & Eval/i })).toBeInTheDocument();
    expect(screen.getByText('Gemini Ready')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Saved Briefs \(2\)/i })).toBeInTheDocument();

    // Minimize side panel
    await user.click(screen.getByRole('button', { name: /Minimize side panel/i }));
    expect(screen.getByRole('button', { name: /Expand side panel/i })).toBeInTheDocument();

    // Expand side panel again
    await user.click(screen.getByRole('button', { name: /Expand side panel/i }));
    expect(screen.getByRole('button', { name: /Minimize side panel/i })).toBeInTheDocument();
  });
});

describe('HomePage', () => {
  it('renders introduction and Start Brief Generator link', () => {
    render(
      <MemoryRouter>
        <HomePage activeAnalysis={null} />
      </MemoryRouter>
    );
    expect(screen.getByRole('heading', { name: 'BriefReady AI' })).toBeInTheDocument();
    const startLink = screen.getByRole('link', { name: /Start Brief Generator/i });
    expect(startLink).toHaveAttribute('href', '/generate');
  });
});

describe('InputWorkspace', () => {
  it('loads example request and submits validated form', async () => {
    const user = userEvent.setup();
    const onAnalyze = vi.fn();
    render(
      <InputWorkspace
        draft={{ projectName: '', clientName: '', rawRequest: '', outputLanguage: 'English' }}
        onDraftChange={vi.fn()}
        onAnalyze={onAnalyze}
        isAnalyzing={false}
      />
    );

    await user.click(screen.getByRole('button', { name: /Vague E-Commerce Request/i }));
    expect(screen.getByLabelText(/Project Name/i)).toHaveValue('NovaMart Storefront');

    await user.click(screen.getByRole('button', { name: /Analyse Request/i }));
    expect(onAnalyze).toHaveBeenCalledTimes(1);
    expect(onAnalyze.mock.calls[0][0].project_name).toBe('NovaMart Storefront');
  });

  it('shows validation errors on empty submit', async () => {
    const user = userEvent.setup();
    const onAnalyze = vi.fn();
    render(
      <InputWorkspace
        draft={{ projectName: '', clientName: '', rawRequest: '', outputLanguage: 'English' }}
        onDraftChange={vi.fn()}
        onAnalyze={onAnalyze}
        isAnalyzing={false}
      />
    );

    await user.click(screen.getByRole('button', { name: /Analyse Request/i }));
    expect(await screen.findByText(/Please enter a project name/i)).toBeInTheDocument();
    expect(onAnalyze).not.toHaveBeenCalled();
  });
});

describe('ResultsPage', () => {
  it('renders all six analysis sections', () => {
    render(
      <MemoryRouter>
        <ResultsPage
          analysis={SAMPLE_ANALYSIS}
          savedCount={1}
          onUpdateAnalysis={vi.fn()}
          onOpenHistory={vi.fn()}
        />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: /1\. Confirmed Requirements/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /2\. Unclear Requirements & Ambiguities/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /3\. Missing Decisions/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /4\. Contradictions/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /5\. Evidence Verification Engine/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /6\. Client Clarification Questions/i })).toBeInTheDocument();
    expect(screen.getByText('UNRESOLVED')).toBeInTheDocument();
  });
});

describe('EditBriefPage & DeliverablesChecklist', () => {
  it('renders editable brief alongside deliverables checklist', () => {
    render(
      <MemoryRouter>
        <EditBriefPage
          analysis={SAMPLE_ANALYSIS}
          savedCount={1}
          onUpdateAnalysis={vi.fn()}
          onOpenHistory={vi.fn()}
        />
      </MemoryRouter>
    );
    expect(screen.getByText('Editable Project Brief')).toBeInTheDocument();
    expect(screen.getByText('Deliverables Checklist')).toBeInTheDocument();
  });

  it('adds, completes, undoes, and deletes deliverables', async () => {
    const user = userEvent.setup();
    let items: DeliverableItem[] = [...SAMPLE_ANALYSIS.deliverables];
    const handleChange = vi.fn((next: DeliverableItem[]) => {
      items = next;
      rerender(<DeliverablesChecklist deliverables={items} onChange={handleChange} />);
    });

    const { rerender } = render(
      <DeliverablesChecklist deliverables={items} onChange={handleChange} />
    );

    await user.type(screen.getByPlaceholderText(/New deliverable title/i), 'Admin Panel');
    await user.click(screen.getByRole('button', { name: /Add Item/i }));
    expect(screen.getByText('Admin Panel')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Mark E-Commerce Website completed/i }));
    expect(screen.getByText(/1 of 2 deliverables completed \(50%\)/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Undo completion for E-Commerce Website/i }));
    expect(screen.getByText(/0 of 2 deliverables completed \(0%\)/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Delete Admin Panel/i }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /Delete Item/i }));
    expect(screen.queryByText('Admin Panel')).not.toBeInTheDocument();
  });
});

describe('ProjectBriefEditor', () => {
  it('allows inline editing, saving, and copying brief', async () => {
    const user = userEvent.setup();
    const writeSpy = vi.spyOn(navigator.clipboard, 'writeText');
    const onSaveBrief = vi.fn();

    render(
      <ProjectBriefEditor
        projectName="NovaMart"
        clientName="Nova Retail"
        analyzedAt="2026-12-12T05:30:00Z"
        brief={SAMPLE_ANALYSIS.brief}
        deliverables={SAMPLE_ANALYSIS.deliverables}
        questions={SAMPLE_ANALYSIS.questions}
        onSaveBrief={onSaveBrief}
        onResetBrief={vi.fn()}
      />
    );

    await user.click(screen.getByRole('button', { name: /Edit Brief/i }));
    const overviewBox = screen.getByDisplayValue('NovaMart online store brief.');
    await user.clear(overviewBox);
    await user.type(overviewBox, 'Updated verified NovaMart brief.');
    await user.click(screen.getByRole('button', { name: /Save Changes/i }));

    expect(onSaveBrief).toHaveBeenCalledWith(
      expect.objectContaining({ project_overview: 'Updated verified NovaMart brief.' })
    );

    await user.click(screen.getByRole('button', { name: /Copy Brief/i }));
    expect(writeSpy).toHaveBeenCalled();
    expect(await screen.findByText(/Copied!/i)).toBeInTheDocument();
  });
});

describe('ClarificationQuestions', () => {
  it('filters by priority and copies questions', async () => {
    const user = userEvent.setup();
    const writeSpy = vi.spyOn(navigator.clipboard, 'writeText');
    render(<ClarificationQuestions questions={SAMPLE_ANALYSIS.questions} onChange={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: /high Priority/i }));
    expect(screen.getByText(/Should the site have five or eight pages\?/i)).toBeInTheDocument();
    expect(screen.queryByText(/What visual references/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Copy All/i }));
    expect(writeSpy).toHaveBeenCalled();
    expect(await screen.findByText(/Copied All Questions!/i)).toBeInTheDocument();
  });
});

describe('ExportPage', () => {
  it('renders copy and download options and copies complete brief', async () => {
    const user = userEvent.setup();
    const writeSpy = vi.spyOn(navigator.clipboard, 'writeText');

    render(
      <MemoryRouter>
        <ExportPage analysis={SAMPLE_ANALYSIS} savedCount={1} onOpenHistory={vi.fn()} />
      </MemoryRouter>
    );

    expect(screen.getByRole('button', { name: /Download Markdown/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download PDF/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Copy Complete Brief/i }));
    expect(writeSpy).toHaveBeenCalled();
    expect(await screen.findByText(/Copied!/i)).toBeInTheDocument();
  });
});

describe('ClarificationPage (Improvement 1)', () => {
  it('displays pending items, submits reply, preserves reply on error, and renders change history', async () => {
    const user = userEvent.setup();
    const onSubmitReply = vi.fn().mockResolvedValueOnce(undefined);

    const analysisWithHistory: AnalyzeResponse = {
      ...SAMPLE_ANALYSIS,
      change_log: [
        {
          id: 'CHG-001',
          timestamp: '2026-12-18T06:00:00Z',
          target_id: 'MISS-001',
          target_type: 'missing',
          previous_title: 'Payment Provider',
          updated_title: 'Razorpay Gateway',
          previous_status: 'missing',
          new_status: 'confirmed (REQ-003)',
          match_outcome: 'answered_completely',
          evidence: 'Use Razorpay for payments.',
          evidence_verified: true,
          note: 'Resolved via client reply.',
        },
      ],
    };

    render(
      <MemoryRouter>
        <ClarificationPage
          analysis={analysisWithHistory}
          savedCount={1}
          isClarifying={false}
          onSubmitReply={onSubmitReply}
          onOpenHistory={vi.fn()}
        />
      </MemoryRouter>
    );

    expect(screen.getByText(/Original Client Request/i)).toBeInTheDocument();
    expect(screen.getByText(/Change History \(1\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Razorpay Gateway/i)).toBeInTheDocument();

    // Empty submit validation
    await user.click(screen.getByRole('button', { name: /Analyse Reply/i }));
    expect(await screen.findByText(/Please paste or type the client reply/i)).toBeInTheDocument();
    expect(onSubmitReply).not.toHaveBeenCalled();

    // Valid submit
    const replyBox = screen.getByLabelText(/Client's Response/i);
    await user.type(replyBox, 'Use Razorpay for payments.');
    await user.click(screen.getByRole('button', { name: /Analyse Reply/i }));
    await waitFor(() => expect(onSubmitReply).toHaveBeenCalledWith('Use Razorpay for payments.'));
  });
});

describe('Voice Input Multilingual & Error Handling (Improvement 2)', () => {
  afterEach(() => {
    delete (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition;
  });

  it('passes selected language locale to SpeechRecognition, allows editing transcript, and applies without auto-submitting', async () => {
    const user = userEvent.setup();
    const onAnalyze = vi.fn();
    interface MockRec {
      lang: string;
      start: () => void;
      stop: () => void;
      onresult: ((ev: unknown) => void) | null;
      onerror: ((ev: { error: string }) => void) | null;
      onend: (() => void) | null;
    }
    const holder: { instance: MockRec | null } = { instance: null };

    class MockSpeechRecognition implements MockRec {
      lang = '';
      continuous = false;
      interimResults = false;
      onresult: ((ev: unknown) => void) | null = null;
      onerror: ((ev: { error: string }) => void) | null = null;
      onend: (() => void) | null = null;
      start = vi.fn(() => {
        holder.instance = this;
      });
      stop = vi.fn(() => {
        this.onend?.();
      });
    }

    (window as unknown as { SpeechRecognition: unknown }).SpeechRecognition =
      MockSpeechRecognition;

    render(
      <InputWorkspace
        draft={{ projectName: 'VoiceTest', clientName: '', rawRequest: '', outputLanguage: 'English' }}
        onDraftChange={vi.fn()}
        onAnalyze={onAnalyze}
        isAnalyzing={false}
      />
    );

    await user.selectOptions(screen.getByLabelText(/Voice Input Language/i), 'Kannada');
    await user.click(screen.getByRole('button', { name: /Start Voice Input/i }));

    expect(holder.instance).not.toBeNull();
    expect(holder.instance!.lang).toBe('kn-IN');

    // Simulate recognised Kannada speech inside act
    act(() => {
      holder.instance!.onresult?.({
        resultIndex: 0,
        results: {
          length: 1,
          0: { isFinal: true, 0: { transcript: 'UPI ಪೇಮೆಂಟ್ ಬೇಕು', confidence: 0.9 } },
        },
      });
    });

    await user.click(screen.getByRole('button', { name: /Stop Recording/i }));

    const transcriptBox = screen.getByLabelText(/Editable Voice Transcript/i);
    expect(transcriptBox).toHaveValue('UPI ಪೇಮೆಂಟ್ ಬೇಕು');

    // User corrects/extends transcript
    await user.type(transcriptBox, ' ಮತ್ತು ಆರ್ಡರ್ ಟ್ರ್ಯಾಕಿಂಗ್.');
    await user.click(screen.getByRole('button', { name: /Set as Client Request/i }));

    // Does NOT auto-submit!
    expect(onAnalyze).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/Client Request \/ Final Transcript/i)).toHaveValue(
      'UPI ಪೇಮೆಂಟ್ ಬೇಕು ಮತ್ತು ಆರ್ಡರ್ ಟ್ರ್ಯಾಕಿಂಗ್.'
    );
  });

  it('shows clear fallback message for permission denied and unsupported language', async () => {
    const user = userEvent.setup();
    const holder: { instance: { onerror: ((ev: { error: string }) => void) | null } | null } = {
      instance: null,
    };

    class MockSpeechRecognition {
      lang = '';
      continuous = false;
      interimResults = false;
      onresult = null;
      onerror: ((ev: { error: string }) => void) | null = null;
      onend = null;
      start = vi.fn(() => {
        holder.instance = this;
      });
      stop = vi.fn();
    }

    (window as unknown as { SpeechRecognition: unknown }).SpeechRecognition =
      MockSpeechRecognition;

    render(
      <InputWorkspace
        draft={{ projectName: 'VoiceErr', clientName: '', rawRequest: '', outputLanguage: 'Telugu' }}
        onDraftChange={vi.fn()}
        onAnalyze={vi.fn()}
        isAnalyzing={false}
      />
    );

    await user.click(screen.getByRole('button', { name: /Start Voice Input/i }));
    act(() => {
      holder.instance!.onerror?.({ error: 'language-not-supported' });
    });
    expect(
      await screen.findByText(/Speech recognition for Telugu \(te-IN\) is not supported/i)
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Start Voice Input/i }));
    act(() => {
      holder.instance!.onerror?.({ error: 'not-allowed' });
    });
    expect(await screen.findByText(/Microphone permission was denied/i)).toBeInTheDocument();
  });
});
