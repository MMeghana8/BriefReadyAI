import re
import unicodedata
from typing import Optional, Tuple
from app.schemas.analysis import (
    AmbiguityItem,
    AnalysisSummary,
    ContradictionItem,
    DeliverableItem,
    EvidenceCheckInput,
    EvidenceCheckResult,
    RequirementItem,
    RequirementStatus,
    VerifyEvidenceResponse,
)

_TYPOGRAPHIC_MAP = str.maketrans(
    {
        "\u2018": "'",
        "\u2019": "'",
        "\u201c": '"',
        "\u201d": '"',
        "\u2013": "-",
        "\u2014": "-",
        "\u00a0": " ",
    }
)


def _normalize_for_match(text: str) -> Tuple[str, list[int]]:
    """
    Normalize text for resilient deterministic matching while building a mapping
    from normalized string indices back to original string indices.
    """
    nfc = unicodedata.normalize("NFC", text)
    out_chars: list[str] = []
    index_map: list[int] = []
    prev_space = False

    for idx, ch in enumerate(nfc):
        mapped = ch.translate(_TYPOGRAPHIC_MAP)
        if mapped.isspace():
            if not prev_space and out_chars:
                out_chars.append(" ")
                index_map.append(idx)
                prev_space = True
        else:
            out_chars.append(mapped)
            index_map.append(idx)
            prev_space = False

    if out_chars and out_chars[-1] == " ":
        out_chars.pop()
        index_map.pop()

    return "".join(out_chars), index_map


def match_evidence_in_text(
    original_text: str, evidence: str
) -> Tuple[bool, str, Optional[int], Optional[int]]:
    """
    Deterministically check whether `evidence` exists inside `original_text`.
    Returns (verified, match_type, start_index, end_index).
    """
    if not evidence or not evidence.strip():
        return False, "none", None, None

    src = unicodedata.normalize("NFC", original_text)
    quote = unicodedata.normalize("NFC", evidence.strip())

    # 1. Exact substring match (case-sensitive)
    pos = src.find(quote)
    if pos != -1:
        return True, "exact", pos, pos + len(quote)

    # 2. Exact case-insensitive match (only for purely ASCII/Latin differences)
    lower_pos = src.casefold().find(quote.casefold())
    if lower_pos != -1:
        return True, "exact", lower_pos, lower_pos + len(quote)

    # 3. Whitespace & typographic punctuation normalized match
    norm_src, idx_map = _normalize_for_match(src)
    norm_quote, _ = _normalize_for_match(quote)
    if len(norm_quote) < 2:
        return False, "none", None, None

    norm_pos = norm_src.casefold().find(norm_quote.casefold())
    if norm_pos != -1 and idx_map:
        start_orig = idx_map[norm_pos]
        end_norm_idx = min(norm_pos + len(norm_quote) - 1, len(idx_map) - 1)
        end_orig = idx_map[end_norm_idx] + 1
        return True, "normalized", start_orig, end_orig

    return False, "none", None, None


def verify_requirements(
    original_text: str, requirements: list[RequirementItem]
) -> list[RequirementItem]:
    """
    Stage 6: Deterministic Python Evidence Verification Engine.
    Rejects any 'confirmed' requirement whose evidence is missing or does not
    appear verbatim in the original client request.
    """
    verified_list: list[RequirementItem] = []

    for req in requirements:
        updated = req.model_copy()
        is_verified, match_type, _, _ = match_evidence_in_text(original_text, req.evidence)
        updated.evidence_verified = is_verified
        updated.match_type = match_type

        if req.status == RequirementStatus.CONFIRMED and not is_verified:
            updated.status = RequirementStatus.UNCLEAR
            updated.verification_note = (
                "Rejected from Confirmed: supporting quotation was missing or not found "
                "verbatim in the original client request."
            )
        elif req.status == RequirementStatus.CONFIRMED and is_verified:
            updated.verification_note = (
                f"Verified verbatim against original request ({match_type} match)."
            )
        elif req.status == RequirementStatus.UNCLEAR and not is_verified and req.evidence.strip():
            updated.verification_note = (
                "Quoted evidence could not be verified verbatim in the original request."
            )
        elif req.status == RequirementStatus.MISSING:
            updated.evidence = ""
            updated.evidence_verified = False
            updated.match_type = "none"
            updated.verification_note = "Missing information; no client evidence provided."
        else:
            updated.verification_note = (
                f"Evidence verified ({match_type} match); requirement remains unclear."
                if is_verified
                else "No supporting verbatim quotation provided."
            )

        verified_list.append(updated)

    return verified_list


def verify_ambiguities(
    original_text: str, ambiguities: list[AmbiguityItem]
) -> list[AmbiguityItem]:
    results: list[AmbiguityItem] = []
    for amb in ambiguities:
        quote = amb.evidence.strip() or amb.statement.strip()
        is_verified, _, _, _ = match_evidence_in_text(original_text, quote)
        item = amb.model_copy()
        item.evidence_verified = is_verified
        results.append(item)
    return results


def verify_contradictions(
    original_text: str, contradictions: list[ContradictionItem]
) -> list[ContradictionItem]:
    results: list[ContradictionItem] = []
    for con in contradictions:
        a_ok, _, _, _ = match_evidence_in_text(original_text, con.evidence_a)
        b_ok, _, _, _ = match_evidence_in_text(original_text, con.evidence_b)
        item = con.model_copy()
        item.evidence_a_verified = a_ok
        item.evidence_b_verified = b_ok
        results.append(item)
    return results


def verify_deliverables(
    original_text: str, deliverables: list[DeliverableItem]
) -> list[DeliverableItem]:
    results: list[DeliverableItem] = []
    for deliv in deliverables:
        is_verified, _, _, _ = match_evidence_in_text(original_text, deliv.evidence)
        item = deliv.model_copy()
        item.evidence_verified = is_verified
        results.append(item)
    return results


def verify_evidence_batch(
    original_text: str, items: list[EvidenceCheckInput]
) -> VerifyEvidenceResponse:
    """Standalone deterministic evidence check used by POST /api/verify-evidence."""
    results: list[EvidenceCheckResult] = []
    verified_count = 0
    rejected_count = 0

    for item in items:
        is_verified, match_type, start_idx, end_idx = match_evidence_in_text(
            original_text, item.evidence
        )
        resulting_status = item.status
        if item.status == RequirementStatus.CONFIRMED and not is_verified:
            resulting_status = RequirementStatus.UNCLEAR
            rejected_count += 1
            note = "Rejected from Confirmed: quotation not found verbatim in original text."
        elif is_verified:
            verified_count += 1
            note = f"Verified ({match_type} match) at characters {start_idx}-{end_idx}."
        else:
            note = "Unverified: quotation not found in original text."

        results.append(
            EvidenceCheckResult(
                id=item.id,
                evidence=item.evidence,
                original_status=item.status,
                resulting_status=resulting_status,
                evidence_verified=is_verified,
                match_type=match_type,
                start_index=start_idx,
                end_index=end_idx,
                verification_note=note,
            )
        )

    return VerifyEvidenceResponse(
        total_checked=len(results),
        verified_count=verified_count,
        rejected_count=rejected_count,
        results=results,
    )


def compute_summary(
    requirements: list[RequirementItem],
    ambiguities: list[AmbiguityItem],
    contradictions: list[ContradictionItem],
) -> AnalysisSummary:
    confirmed = sum(1 for r in requirements if r.status == RequirementStatus.CONFIRMED)
    unclear = sum(1 for r in requirements if r.status == RequirementStatus.UNCLEAR)
    missing = sum(1 for r in requirements if r.status == RequirementStatus.MISSING)
    verified_ev = sum(1 for r in requirements if r.evidence_verified)
    unverified_ev = sum(
        1
        for r in requirements
        if r.status != RequirementStatus.MISSING and not r.evidence_verified
    )

    return AnalysisSummary(
        total_requirements=len(requirements),
        confirmed_count=confirmed,
        unclear_count=unclear,
        missing_count=missing,
        ambiguity_count=sum(1 for a in ambiguities if not a.resolved),
        contradiction_count=sum(
            1 for c in contradictions if c.resolution_status.value != "resolved"
        ),
        verified_evidence_count=verified_ev,
        unverified_evidence_count=unverified_ev,
    )
