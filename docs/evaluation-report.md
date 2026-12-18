# BriefReady AI — Round 3 Evaluation, Multilingual & Accessibility Report

## 1. Evaluation Methodology & Metric Definitions

Evaluation was executed against the **16-case manually labelled dataset** (`backend/evaluation/dataset.json`) covering clear, vague, missing-info, contradictory, short, complex, Unicode/punctuation, and multilingual (Hindi, Kannada, Telugu) client requests.

For each category (`confirmed`, `unclear`, `missing`, `contradictions`):
- **True Positive (TP):** Number of expected ground-truth concepts matched in the predicted items for that category.
- **False Negative (FN):** Expected ground-truth concepts missed in that category.
- **False Positive (FP):** Predicted items in that category exceeding matched ground-truth concepts (`max(0, predicted_count - TP)`).
- **Precision** $= \frac{TP}{TP + FP}$, **Recall** $= \frac{TP}{TP + FN}$, **F1-score** $= \frac{2 \cdot \text{Precision} \cdot \text{Recall}}{\text{Precision} + \text{Recall}}$.
- **Unsupported Quotation Rejection Rate:** Percentage of adversarial fabricated/empty quotations rejected from `confirmed` by the Stage 6 deterministic Python verifier (`verify_requirements`).

---

## 2. Measured Baseline Results (Live Gemini Run)

- **Timestamp:** `2026-12-18T06:42:41.185920+00:00`
- **Model:** `gemini-3.5-flash-lite` (live API)
- **Dataset Size:** 16 cases (`16 succeeded`, `0 failed`)
- **Unsupported Quote Rejection Rate:** **100.0%** (`5 / 5` fabricated/empty quotations rejected)

| Category | Precision | Recall | F1-Score | TP | FP | FN |
|---|---:|---:|---:|---:|---:|---:|
| **Confirmed Requirements** | 82.26% | 92.73% | **87.18%** | 51 | 11 | 4 |
| **Unclear & Ambiguities** | 55.56% | 76.92% | **64.52%** | 20 | 16 | 6 |
| **Missing Decisions** | 34.15% | 48.28% | **40.00%** | 14 | 27 | 15 |
| **Contradictions** | 100.00% | 100.00% | **100.00%** | 4 | 0 | 0 |

### Honest Analysis of Results
- **Strengths:** Contradiction detection reached `100%` F1 (`4/4` conflicts caught) and deterministic unsupported-quote rejection achieved `100%` (`5/5` rejected). Confirmed requirement extraction achieved `92.73%` recall and `87.18%` F1.
- **Why Missing Decisions F1 measured 40.00%:** Two concrete factors observed in `latest_report.json`:
  1. Gemini regularly identifies additional valid missing decisions (e.g., acceptance criteria, hosting, user roles) beyond the 2 minimal labels in `dataset.json` (`FP = 27`).
  2. On multilingual cases (`EVAL-08` Hindi, `EVAL-09` Kannada, `EVAL-10` Telugu), Gemini outputs `missing_decisions` titles in Hindi/Kannada/Telugu script as requested, whereas the evaluation script checked English keywords (`"deadline"`, `"deployment"`), yielding `0%` keyword recall on those three cases.
- **Note on Baseline:** This is the first measured Round 3 evaluation on the 16-case dataset (`latest_report.json`), serving as our verified baseline rather than fabricated before/after numbers.

---

## 3. Multilingual & Speech Recognition Testing Matrix

Speech recognition testing is separated from text-analysis testing (typed multilingual requests do **not** prove browser microphone recognition works).

| Language | Script / Locale | Text Analysis & Verbatim Verification | Speech Recognition Test Status |
|---|---|---|---|
| **English** | Latin / `en-IN` | Verified via `pytest` (`test_briefready.py`) & live eval (`EVAL-01..07`, `11..16`) | Hook & UI flow tested via Vitest mock `SpeechRecognition`; live mic depends on host browser/mic permissions |
| **Hindi** | Devanagari / `hi-IN` | Verified via `pytest` (`test_multilingual.py`) & live eval (`EVAL-08`) | Locale `hi-IN` mapped in `useSpeechInput.ts`; live browser voice accuracy depends on Chrome/Edge Web Speech support |
| **Kannada** | Kannada / `kn-IN` | Verified via `pytest` (`test_briefready.py`) & live eval (`EVAL-09`) | Locale `kn-IN` + transcript editing tested via Vitest mock `SpeechRecognition` |
| **Telugu** | Telugu / `te-IN` | Verified via `pytest` (`test_multilingual.py`) & live eval (`EVAL-10`), including rejecting translated English quote | `language-not-supported` & `not-allowed` error fallbacks verified in Vitest |

---

## 4. Accessibility Review Summary (Checkable Items)

Checked across `App.tsx`, `Navbar.tsx`, `InputWorkspace.tsx`, `ClarificationPage.tsx`, `ResultsPage.tsx`, `EditBriefPage.tsx`, `ExportPage.tsx`, and `ReliabilityPage.tsx`:
- **Keyboard Navigation & Skip Link:** Added a keyboard-accessible `"Skip to main content"` link (`<a href="#main-content">`) and focusable `<main id="main-content" tabIndex={-1}>`. All buttons, links, selects, and inputs use native semantic HTML elements.
- **Visible Focus Indicators:** Added `focus-visible:ring-2 focus-visible:ring-blue-500` and `focus:ring-2` styles across primary actions, inputs, and navigation controls.
- **Form Labels & Error Associations:** Associated `<label htmlFor="...">` with every input/select/textarea and added `aria-invalid` + `aria-describedby` on `projectName`, `rawRequest`, and `clientReply`.
- **Live Regions & Non-Color Status:** Loading and voice recording banners use `role="status"` and `aria-live="polite"`; errors use `role="alert"`; status badges pair icons + text labels (never color alone).
- **Limitation:** This is a targeted code and keyboard/contrast review, not a full WCAG 2.1 AA screen-reader compliance audit.

---

## 5. Implementation Status

- **Completed:** Clarification Loop (`POST /api/clarify`, `ClarificationPage`, reply matching, deterministic reply verification, conflict preservation, local change history, brief/checklist/questions regeneration); Multilingual Voice Input (language selector, start/stop recording, editable transcript, retake/discard, error fallbacks, manual typing); 16-case Evaluation Dataset + Python evaluation script + `GET /api/evaluation` + `ReliabilityPage`; hardened `422`/`429`/`502`/`503`/`504` error handling; 21 backend pytest + 13 frontend Vitest tests.
- **Partially Completed:** Live browser microphone capture in Kannada/Hindi/Telugu/English depends on each user's browser Web Speech API support and physical microphone hardware (cannot be automated headlessly without a physical mic).
- **Known Limitations:** Change history and saved analyses are stored locally in browser `localStorage` (not synced to a cloud database); evaluation script uses concept keyword matching rather than semantic embeddings; PDF export uses `fpdf2` core Helvetica font (`latin-1` fallback for non-Latin scripts).
