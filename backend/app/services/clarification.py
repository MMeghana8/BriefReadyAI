from datetime import datetime, timezone
import unicodedata
from app.agents.gemini_analyst import GeminiAnalyst
from app.core.config import Settings
from app.schemas.analysis import (
    AmbiguityItem,
    ChangeLogEntry,
    ClarifyRequest,
    ClarifyResponse,
    ContradictionItem,
    DeliverableItem,
    MissingDecisionItem,
    PriorityLevel,
    ReplyMatchOutcome,
    RequirementCategory,
    RequirementItem,
    RequirementStatus,
    ResolutionStatus,
)
from app.services.brief_builder import build_project_brief, synthesize_questions
from app.services.evidence_verifier import (
    compute_summary,
    match_evidence_in_text,
    verify_deliverables,
    verify_requirements,
)


class ClarificationPipeline:
    """
    Clarification Loop Engine:
    - Matches client replies against pending requirements, ambiguities, missing decisions,
      and contradictions.
    - Verifies every new quotation deterministically against the actual client reply.
    - Preserves earlier confirmed decisions (flagging conflicts rather than overwriting).
    - Records an auditable before-and-after change log and regenerates brief, checklist,
      and remaining open questions.
    """

    def __init__(self, settings: Settings, analyst: GeminiAnalyst | None = None) -> None:
        self.settings = settings
        self.analyst = analyst or GeminiAnalyst(settings)

    async def run(self, request: ClarifyRequest) -> ClarifyResponse:
        reply_text = unicodedata.normalize("NFC", request.client_reply.strip())
        now_iso = datetime.now(timezone.utc).isoformat()

        llm_out = await self.analyst.analyze_clarification(
            project_name=request.project_name,
            output_language=request.output_language,
            client_reply=reply_text,
            requirements=request.requirements,
            ambiguities=request.ambiguities,
            missing_decisions=request.missing_decisions,
            contradictions=request.contradictions,
        )

        reqs = [r.model_copy() for r in request.requirements]
        amgs = [a.model_copy() for a in request.ambiguities]
        misses = [m.model_copy() for m in request.missing_decisions]
        cons = [c.model_copy() for c in request.contradictions]
        delivs = [d.model_copy() for d in request.deliverables]

        req_map = {r.id: r for r in reqs}
        amb_map = {a.id: a for a in amgs}
        miss_map = {m.id: m for m in misses}
        con_map = {c.id: c for c in cons}

        new_changes: list[ChangeLogEntry] = []
        change_seq = len(request.change_log) + 1

        def record_change(
            target_id: str,
            target_type: str,
            prev_title: str,
            upd_title: str,
            prev_status: str,
            new_status: str,
            outcome: ReplyMatchOutcome,
            evidence: str,
            verified: bool,
            note: str,
        ) -> None:
            nonlocal change_seq
            new_changes.append(
                ChangeLogEntry(
                    id=f"CHG-{change_seq:03d}",
                    timestamp=now_iso,
                    target_id=target_id,
                    target_type=target_type,
                    previous_title=prev_title,
                    updated_title=upd_title,
                    previous_status=prev_status,
                    new_status=new_status,
                    match_outcome=outcome,
                    evidence=evidence,
                    evidence_verified=verified,
                    note=note,
                )
            )
            change_seq += 1

        next_req_num = len(reqs) + 1
        next_con_num = len(cons) + 1

        for match in llm_out.matches:
            if match.outcome == ReplyMatchOutcome.UNANSWERED:
                continue

            ev_quote = (match.evidence or "").strip()
            ev_verified, match_type, _, _ = match_evidence_in_text(reply_text, ev_quote)

            # 1. Existing Requirement match
            if match.target_id in req_map:
                target_req = req_map[match.target_id]
                prev_title = target_req.title
                prev_status = target_req.status.value

                # Never overwrite an earlier confirmed requirement
                if target_req.status == RequirementStatus.CONFIRMED:
                    if match.outcome == ReplyMatchOutcome.CONFLICT:
                        con_id = f"CON-{next_con_num:03d}"
                        next_con_num += 1
                        cons.append(
                            ContradictionItem(
                                id=con_id,
                                description=(
                                    f"Client reply conflicts with confirmed requirement "
                                    f"[{target_req.id}] {target_req.title}."
                                ),
                                evidence_a=target_req.evidence or target_req.description,
                                evidence_b=ev_quote or (match.updated_description or ""),
                                evidence_a_verified=target_req.evidence_verified,
                                evidence_b_verified=ev_verified,
                                resolution_status=ResolutionStatus.UNRESOLVED,
                                question=match.conflict_question
                                or (
                                    f"Your earlier request specified '{target_req.title}' "
                                    f"(\"{target_req.evidence}\"), while your reply says "
                                    f"\"{ev_quote}\". Which should we follow?"
                                ),
                            )
                        )
                        record_change(
                            target_id=target_req.id,
                            target_type="requirement",
                            prev_title=prev_title,
                            upd_title=match.updated_title or prev_title,
                            prev_status=prev_status,
                            new_status=f"{prev_status} (conflict flagged: {con_id})",
                            outcome=ReplyMatchOutcome.CONFLICT,
                            evidence=ev_quote,
                            verified=ev_verified,
                            note=(
                                match.note
                                or f"Preserved confirmed {target_req.id}; flagged conflict {con_id} for review."
                            ),
                        )
                    continue

                # Pending (unclear or missing) requirement
                if match.outcome == ReplyMatchOutcome.ANSWERED_COMPLETELY:
                    if ev_verified:
                        target_req.status = RequirementStatus.CONFIRMED
                        target_req.evidence = ev_quote
                        target_req.evidence_verified = True
                        target_req.match_type = match_type
                        if match.updated_title:
                            target_req.title = match.updated_title.strip()
                        if match.updated_description:
                            target_req.description = match.updated_description.strip()
                        target_req.verification_note = (
                            f"Confirmed via client reply ({match_type} match)."
                        )
                        record_change(
                            target_id=target_req.id,
                            target_type="requirement",
                            prev_title=prev_title,
                            upd_title=target_req.title,
                            prev_status=prev_status,
                            new_status=RequirementStatus.CONFIRMED.value,
                            outcome=ReplyMatchOutcome.ANSWERED_COMPLETELY,
                            evidence=ev_quote,
                            verified=True,
                            note=match.note or "Resolved with verified client reply quotation.",
                        )
                    else:
                        target_req.status = RequirementStatus.UNCLEAR
                        target_req.evidence_verified = False
                        target_req.match_type = "none"
                        target_req.verification_note = (
                            "Clarification reply quotation could not be verified verbatim; kept Unclear."
                        )
                        record_change(
                            target_id=target_req.id,
                            target_type="requirement",
                            prev_title=prev_title,
                            upd_title=prev_title,
                            prev_status=prev_status,
                            new_status=RequirementStatus.UNCLEAR.value,
                            outcome=ReplyMatchOutcome.ANSWERED_COMPLETELY,
                            evidence=ev_quote,
                            verified=False,
                            note="Rejected promotion to Confirmed: quotation not verified in client reply.",
                        )

                elif match.outcome == ReplyMatchOutcome.ANSWERED_PARTIALLY:
                    target_req.status = RequirementStatus.UNCLEAR
                    if ev_verified:
                        target_req.evidence = ev_quote
                        target_req.evidence_verified = True
                        target_req.match_type = match_type
                    if match.updated_description:
                        target_req.description = match.updated_description.strip()
                    target_req.verification_note = (
                        "Partially answered in client reply; remains Unclear until fully specified."
                    )
                    record_change(
                        target_id=target_req.id,
                        target_type="requirement",
                        prev_title=prev_title,
                        upd_title=target_req.title,
                        prev_status=prev_status,
                        new_status=RequirementStatus.UNCLEAR.value,
                        outcome=ReplyMatchOutcome.ANSWERED_PARTIALLY,
                        evidence=ev_quote,
                        verified=ev_verified,
                        note=match.note or "Partially answered; retained unresolved status.",
                    )

            # 2. Ambiguity match
            elif match.target_id in amb_map:
                target_amb = amb_map[match.target_id]
                if target_amb.resolved:
                    continue
                if match.outcome == ReplyMatchOutcome.ANSWERED_COMPLETELY and ev_verified:
                    target_amb.resolved = True
                    target_amb.resolution_evidence = ev_quote
                    new_req_id = f"REQ-{next_req_num:03d}"
                    next_req_num += 1
                    new_title = (match.updated_title or f"Clarified: {target_amb.statement}").strip()
                    new_desc = (match.updated_description or ev_quote).strip()
                    reqs.append(
                        RequirementItem(
                            id=new_req_id,
                            title=new_title,
                            description=new_desc,
                            category=RequirementCategory.NON_FUNCTIONAL,
                            status=RequirementStatus.CONFIRMED,
                            evidence=ev_quote,
                            evidence_verified=True,
                            match_type=match_type,
                            verification_note=f"Clarified from {target_amb.id} via client reply ({match_type} match).",
                            priority=PriorityLevel.MEDIUM,
                        )
                    )
                    record_change(
                        target_id=target_amb.id,
                        target_type="ambiguity",
                        prev_title=target_amb.statement,
                        upd_title=new_title,
                        prev_status="ambiguous",
                        new_status=f"resolved ({new_req_id}: confirmed)",
                        outcome=ReplyMatchOutcome.ANSWERED_COMPLETELY,
                        evidence=ev_quote,
                        verified=True,
                        note=match.note or f"Ambiguity resolved and recorded as {new_req_id}.",
                    )
                else:
                    record_change(
                        target_id=target_amb.id,
                        target_type="ambiguity",
                        prev_title=target_amb.statement,
                        upd_title=target_amb.statement,
                        prev_status="ambiguous",
                        new_status="ambiguous",
                        outcome=match.outcome,
                        evidence=ev_quote,
                        verified=ev_verified,
                        note=(
                            "Quotation failed verification in client reply; ambiguity kept unresolved."
                            if match.outcome == ReplyMatchOutcome.ANSWERED_COMPLETELY and not ev_verified
                            else (match.note or "Ambiguity remains unresolved.")
                        ),
                    )

            # 3. Missing Decision match
            elif match.target_id in miss_map:
                target_miss = miss_map[match.target_id]
                if target_miss.resolved:
                    continue
                if match.outcome == ReplyMatchOutcome.ANSWERED_COMPLETELY and ev_verified:
                    target_miss.resolved = True
                    target_miss.resolution_evidence = ev_quote
                    new_req_id = f"REQ-{next_req_num:03d}"
                    next_req_num += 1
                    new_title = (match.updated_title or target_miss.title).strip()
                    new_desc = (match.updated_description or ev_quote).strip()
                    cat = (
                        RequirementCategory.DEADLINE
                        if "deadline" in new_title.lower() or "timeline" in new_title.lower()
                        else RequirementCategory.TECHNICAL
                    )
                    reqs.append(
                        RequirementItem(
                            id=new_req_id,
                            title=new_title,
                            description=new_desc,
                            category=cat,
                            status=RequirementStatus.CONFIRMED,
                            evidence=ev_quote,
                            evidence_verified=True,
                            match_type=match_type,
                            verification_note=f"Resolved {target_miss.id} via client reply ({match_type} match).",
                            priority=target_miss.priority,
                        )
                    )
                    record_change(
                        target_id=target_miss.id,
                        target_type="missing",
                        prev_title=target_miss.title,
                        upd_title=new_title,
                        prev_status="missing",
                        new_status=f"confirmed ({new_req_id})",
                        outcome=ReplyMatchOutcome.ANSWERED_COMPLETELY,
                        evidence=ev_quote,
                        verified=True,
                        note=match.note or f"Missing decision resolved and promoted to {new_req_id}.",
                    )
                else:
                    record_change(
                        target_id=target_miss.id,
                        target_type="missing",
                        prev_title=target_miss.title,
                        upd_title=target_miss.title,
                        prev_status="missing",
                        new_status="missing",
                        outcome=match.outcome,
                        evidence=ev_quote,
                        verified=ev_verified,
                        note=(
                            "Quotation failed verification in client reply; missing decision kept unresolved."
                            if match.outcome == ReplyMatchOutcome.ANSWERED_COMPLETELY and not ev_verified
                            else (match.note or "Missing decision partially answered or still unresolved.")
                        ),
                    )

            # 4. Contradiction resolution match
            elif match.target_id in con_map:
                target_con = con_map[match.target_id]
                if (
                    match.outcome == ReplyMatchOutcome.ANSWERED_COMPLETELY
                    and ev_verified
                    and target_con.resolution_status != ResolutionStatus.RESOLVED
                ):
                    target_con.resolution_status = ResolutionStatus.RESOLVED
                    new_req_id = f"REQ-{next_req_num:03d}"
                    next_req_num += 1
                    new_title = (match.updated_title or f"Resolved: {target_con.description}").strip()
                    reqs.append(
                        RequirementItem(
                            id=new_req_id,
                            title=new_title,
                            description=(match.updated_description or ev_quote).strip(),
                            category=RequirementCategory.CONSTRAINT,
                            status=RequirementStatus.CONFIRMED,
                            evidence=ev_quote,
                            evidence_verified=True,
                            match_type=match_type,
                            verification_note=f"Resolved contradiction {target_con.id} via client reply.",
                            priority=PriorityLevel.HIGH,
                        )
                    )
                    record_change(
                        target_id=target_con.id,
                        target_type="contradiction",
                        prev_title=target_con.description,
                        upd_title=new_title,
                        prev_status="unresolved",
                        new_status=f"resolved ({new_req_id})",
                        outcome=ReplyMatchOutcome.ANSWERED_COMPLETELY,
                        evidence=ev_quote,
                        verified=True,
                        note=match.note or f"Contradiction resolved by client reply ({new_req_id}).",
                    )

        # Verify any newly introduced requirements strictly against client_reply
        if llm_out.new_requirements:
            raw_new_reqs = []
            for item in llm_out.new_requirements:
                assigned_id = f"REQ-{next_req_num:03d}"
                next_req_num += 1
                raw_new_reqs.append(
                    RequirementItem(
                        id=assigned_id,
                        title=item.title,
                        description=item.description,
                        category=item.category,
                        status=item.status,
                        evidence=item.evidence,
                        priority=item.priority,
                    )
                )
            verified_new_reqs = verify_requirements(reply_text, raw_new_reqs)
            for new_r in verified_new_reqs:
                reqs.append(new_r)
                record_change(
                    target_id=new_r.id,
                    target_type="new",
                    prev_title="(New requirement in reply)",
                    upd_title=new_r.title,
                    prev_status="none",
                    new_status=new_r.status.value,
                    outcome=ReplyMatchOutcome.NEW_REQUIREMENT,
                    evidence=new_r.evidence,
                    verified=new_r.evidence_verified,
                    note=new_r.verification_note or "Extracted from client reply.",
                )

        # Verify and merge new deliverables without overwriting existing checklist progress
        if llm_out.new_deliverables:
            existing_titles = {d.title.strip().lower() for d in delivs}
            next_del_num = len(delivs) + 1
            raw_new_delivs = []
            for item in llm_out.new_deliverables:
                if item.title.strip().lower() in existing_titles:
                    continue
                raw_new_delivs.append(
                    DeliverableItem(
                        id=f"DEL-{next_del_num:03d}",
                        title=item.title,
                        description=item.description,
                        evidence=item.evidence,
                        completed=False,
                    )
                )
                next_del_num += 1
            delivs.extend(verify_deliverables(reply_text, raw_new_delivs))

        # Regenerate Brief, remaining Questions, and Summary
        brief = build_project_brief(
            project_name=request.project_name,
            client_name=request.client_name,
            requirements=reqs,
            ambiguities=amgs,
            missing_decisions=misses,
            contradictions=cons,
            deliverables=delivs,
            llm_overview=llm_out.project_overview,
        )

        questions = synthesize_questions(
            requirements=reqs,
            ambiguities=amgs,
            missing_decisions=misses,
            contradictions=cons,
        )

        summary = compute_summary(reqs, amgs, cons)
        full_change_log = list(request.change_log) + new_changes
        full_reply_history = list(request.reply_history) + [reply_text]

        return ClarifyResponse(
            reply_text=reply_text,
            clarified_at=now_iso,
            model_used=self.settings.gemini_model,
            summary=summary,
            requirements=reqs,
            ambiguities=amgs,
            missing_decisions=misses,
            contradictions=cons,
            deliverables=delivs,
            questions=questions,
            brief=brief,
            new_changes=new_changes,
            change_log=full_change_log,
            reply_history=full_reply_history,
        )
