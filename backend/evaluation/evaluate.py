r"""
BriefReady AI — Reproducible Evaluation Script

Evaluates the real AnalysisPipeline (including Google Gemini extraction and
deterministic Python evidence verification) against the 16-case manually
labelled evaluation dataset in backend/evaluation/dataset.json.

Metric Definitions:
- Concept-level Precision / Recall / F1 per category (confirmed, unclear, missing, contradictions):
  Each expected concept keyword in a case is matched against the concatenation
  of extracted items' title/description/statement/reason/evidence for that category.
  * TP = number of expected concepts matched in the predicted category items
  * FN = number of expected concepts missed in that category
  * FP = max(0, len(predicted_items_in_category) - TP) when predicted items exceed matched concepts
- Unsupported Quotation Rejection Rate:
  Tests an adversarial batch of fabricated quotations through the Stage 6
  deterministic verifier (`verify_requirements`) and checks what percentage are
  rejected from `confirmed`.

Usage:
  cd backend
  .\.venv\Scripts\python.exe -m evaluation.evaluate
"""

import argparse
import asyncio
from datetime import datetime, timezone
import json
from pathlib import Path
from typing import Any, Dict, List

from app.core.config import get_settings
from app.schemas.analysis import (
    AnalyzeRequest,
    OutputLanguage,
    RequirementItem,
    RequirementStatus,
)
from app.services.analyzer import AnalysisPipeline
from app.services.evidence_verifier import verify_requirements

HERE = Path(__file__).resolve().parent
DATASET_PATH = HERE / "dataset.json"
REPORT_PATH = HERE / "latest_report.json"


def _pr_f1(tp: int, fp: int, fn: int) -> Dict[str, Any]:
    precision = tp / (tp + fp) if (tp + fp) > 0 else (1.0 if fn == 0 else 0.0)
    recall = tp / (tp + fn) if (tp + fn) > 0 else 1.0
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0
    return {
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "f1": round(f1, 4),
        "tp": tp,
        "fp": fp,
        "fn": fn,
    }


def _match_concepts(expected_keywords: List[str], predicted_texts: List[str]) -> Dict[str, int]:
    joined = " ".join(predicted_texts).lower()
    tp = sum(1 for kw in expected_keywords if kw.lower() in joined)
    fn = len(expected_keywords) - tp
    fp = max(0, len(predicted_texts) - tp) if expected_keywords else len(predicted_texts)
    return {"tp": tp, "fp": fp, "fn": fn}


def _test_unsupported_quotations() -> Dict[str, int]:
    """Adversarial check on Stage 6 deterministic evidence verifier."""
    cases = [
        ("Build a blog with markdown posts.", "must integrate SAP ERP"),
        ("Create a booking form with email alerts.", "supports Apple Pay biometrics"),
        ("ಹೊಸ ವೆಬ್‌ಸೈಟ್ ನಿರ್ಮಿಸಿ.", "blockchain smart contracts"),
        ("Simple contact page.", ""),
        ("E-commerce site with login.", "user authentication via SAML2 SSO"),
    ]
    raw_reqs = [
        RequirementItem(
            id=f"ADV-{i}",
            title=f"Adversarial {i}",
            description="Injected unsupported requirement",
            status=RequirementStatus.CONFIRMED,
            evidence=fake_quote,
        )
        for i, (_, fake_quote) in enumerate(cases, start=1)
    ]
    rejected = 0
    for (orig, _), req in zip(cases, raw_reqs):
        res = verify_requirements(orig, [req])[0]
        if res.status != RequirementStatus.CONFIRMED and not res.evidence_verified:
            rejected += 1
    return {"tested": len(cases), "rejected": rejected}


async def run_evaluation(limit: int | None = None) -> Dict[str, Any]:
    settings = get_settings()
    dataset = json.loads(DATASET_PATH.read_text(encoding="utf-8"))
    if limit:
        dataset = dataset[:limit]

    pipeline = AnalysisPipeline(settings=settings)
    totals = {
        "confirmed": {"tp": 0, "fp": 0, "fn": 0},
        "unclear": {"tp": 0, "fp": 0, "fn": 0},
        "missing": {"tp": 0, "fp": 0, "fn": 0},
        "contradictions": {"tp": 0, "fp": 0, "fn": 0},
    }
    per_case: List[Dict[str, Any]] = []
    successful = 0
    failed = 0

    for idx, case in enumerate(dataset):
        if idx > 0:
            await asyncio.sleep(0.5)

        lang = OutputLanguage(case.get("language", "English"))
        req = AnalyzeRequest(
            project_name=case["project_name"],
            raw_request=case["raw_request"],
            output_language=lang,
        )

        try:
            res = await pipeline.run(req)
            successful += 1

            confirmed_texts = [
                f"{r.title} {r.description} {r.evidence}"
                for r in res.requirements
                if r.status == RequirementStatus.CONFIRMED
            ]
            unclear_texts = [
                f"{r.title} {r.description} {r.evidence}"
                for r in res.requirements
                if r.status == RequirementStatus.UNCLEAR
            ] + [f"{a.statement} {a.reason}" for a in res.ambiguities]
            missing_texts = [
                f"{m.title} {m.reason}" for m in res.missing_decisions
            ] + [
                f"{r.title} {r.description}"
                for r in res.requirements
                if r.status == RequirementStatus.MISSING
            ]
            contradiction_texts = [
                f"{c.description} {c.evidence_a} {c.evidence_b}" for c in res.contradictions
            ]

            c_m = _match_concepts(case["expected_confirmed_keywords"], confirmed_texts)
            u_m = _match_concepts(case["expected_unclear_keywords"], unclear_texts)
            m_m = _match_concepts(case["expected_missing_keywords"], missing_texts)
            x_m = _match_concepts(case["expected_contradiction_keywords"], contradiction_texts)

            for k, counts in [
                ("confirmed", c_m),
                ("unclear", u_m),
                ("missing", m_m),
                ("contradictions", x_m),
            ]:
                totals[k]["tp"] += counts["tp"]
                totals[k]["fp"] += counts["fp"]
                totals[k]["fn"] += counts["fn"]

            per_case.append(
                {
                    "id": case["id"],
                    "title": case["title"],
                    "category": case["category"],
                    "language": case["language"],
                    "status": "ok",
                    "confirmed_f1": _pr_f1(**c_m)["f1"],
                    "unclear_f1": _pr_f1(**u_m)["f1"],
                    "missing_f1": _pr_f1(**m_m)["f1"],
                    "contradiction_f1": _pr_f1(**x_m)["f1"],
                    "error": None,
                }
            )
            print(f"[OK] {case['id']} ({case['title']})", flush=True)
        except Exception as exc:
            failed += 1
            per_case.append(
                {
                    "id": case["id"],
                    "title": case["title"],
                    "category": case["category"],
                    "language": case["language"],
                    "status": "error",
                    "confirmed_f1": 0.0,
                    "unclear_f1": 0.0,
                    "missing_f1": 0.0,
                    "contradiction_f1": 0.0,
                    "error": str(exc)[:180],
                }
            )
            print(f"[ERR] {case['id']}: {str(exc)[:120]}", flush=True)

    adv = _test_unsupported_quotations()
    report = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "mode": "live_gemini",
        "model_used": settings.gemini_model,
        "dataset_size": len(dataset),
        "successful_runs": successful,
        "failed_runs": failed,
        "unsupported_quote_rejection_rate": round(
            adv["rejected"] / adv["tested"], 4
        )
        if adv["tested"]
        else 1.0,
        "unsupported_quotes_tested": adv["tested"],
        "unsupported_quotes_rejected": adv["rejected"],
        "metrics": {k: _pr_f1(**v) for k, v in totals.items()},
        "per_case": per_case,
    }
    REPORT_PATH.write_text(json.dumps(report, indent=2), encoding="utf-8")
    return report


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate BriefReady AI pipeline")
    parser.add_argument("--limit", type=int, default=None, help="Optional case limit")
    args = parser.parse_args()
    report = asyncio.run(run_evaluation(limit=args.limit))
    print("\n=== EVALUATION SUMMARY ===")
    print(json.dumps({k: v for k, v in report.items() if k != "per_case"}, indent=2))


if __name__ == "__main__":
    main()
