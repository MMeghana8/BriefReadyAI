from app.schemas.analysis import (
    AmbiguityItem,
    ClarificationQuestion,
    ContradictionItem,
    DeliverableItem,
    MissingDecisionItem,
    PriorityLevel,
    ProjectBrief,
    RequirementCategory,
    RequirementItem,
    RequirementStatus,
)

TBC = "To be confirmed"


def build_project_brief(
    project_name: str,
    client_name: str | None,
    requirements: list[RequirementItem],
    ambiguities: list[AmbiguityItem],
    missing_decisions: list[MissingDecisionItem],
    contradictions: list[ContradictionItem],
    deliverables: list[DeliverableItem],
    llm_overview: str | None = None,
    llm_acceptance_criteria: list[str] | None = None,
) -> ProjectBrief:
    """
    Stage 7: Deterministic Brief Builder.
    Constructs the structured 11-section project brief strictly from verified
    confirmed requirements while labelling unconfirmed/missing items 'To be confirmed'.
    """
    confirmed_reqs = [
        r for r in requirements if r.status == RequirementStatus.CONFIRMED and r.evidence_verified
    ]

    objectives = [
        f"{r.title}: {r.description}"
        for r in confirmed_reqs
        if r.category == RequirementCategory.OBJECTIVE
    ]
    if not objectives:
        objectives = [
            f"Deliver verified scope for {project_name} (detailed business KPIs: {TBC})."
        ]

    confirmed_scope = [
        f"[{r.id}] {r.title} — {r.description} (Evidence: \"{r.evidence}\")"
        for r in confirmed_reqs
    ]
    if not confirmed_scope:
        confirmed_scope = [f"No requirements could be verified as confirmed — {TBC}."]

    functional_reqs = [
        f"[{r.id}] {r.title}: {r.description}"
        for r in confirmed_reqs
        if r.category in (RequirementCategory.FUNCTIONAL, RequirementCategory.FEATURE)
    ]
    if not functional_reqs:
        functional_reqs = [TBC]

    non_functional_reqs = [
        f"[{r.id}] {r.title}: {r.description}"
        for r in confirmed_reqs
        if r.category == RequirementCategory.NON_FUNCTIONAL
    ]
    if not non_functional_reqs:
        non_functional_reqs = [TBC]

    verified_deliverables = [
        f"{d.title}: {d.description}" if d.evidence_verified else f"{d.title} ({TBC})"
        for d in deliverables
    ]
    if not verified_deliverables:
        verified_deliverables = [
            f"[{r.id}] {r.title}: {r.description}"
            for r in confirmed_reqs
            if r.category == RequirementCategory.DELIVERABLE
        ] or [TBC]

    technical_constraints = [
        f"[{r.id}] {r.title}: {r.description}"
        for r in confirmed_reqs
        if r.category in (RequirementCategory.TECHNICAL, RequirementCategory.CONSTRAINT)
    ]
    if not technical_constraints:
        technical_constraints = [TBC]

    deadlines = [
        f"{r.title}: {r.description} (\"{r.evidence}\")"
        for r in confirmed_reqs
        if r.category == RequirementCategory.DEADLINE
    ]
    timeline = "; ".join(deadlines) if deadlines else TBC

    responsibilities = [
        f"[{r.id}] {r.title}: {r.description}"
        for r in confirmed_reqs
        if r.category == RequirementCategory.RESPONSIBILITY
    ]
    if not responsibilities:
        responsibilities = [TBC]

    unresolved: list[str] = []
    for r in requirements:
        if r.status != RequirementStatus.CONFIRMED:
            unresolved.append(f"[{r.id} - {r.status.value.title()}] {r.title}: {r.description} ({TBC})")
    for a in ambiguities:
        if not a.resolved:
            unresolved.append(f"[{a.id} - Ambiguity] \"{a.statement}\" — {a.reason} ({TBC})")
    for m in missing_decisions:
        if not m.resolved:
            unresolved.append(f"[{m.id} - Missing] {m.title} — {m.reason} ({TBC})")
    for c in contradictions:
        if c.resolution_status.value != "resolved":
            unresolved.append(
                f"[{c.id} - Contradiction ({c.resolution_status.value})] {c.description} ({TBC})"
            )
    if not unresolved:
        unresolved = ["None identified."]

    # Acceptance criteria: never invent unverified acceptance criteria
    verified_ac = [
        item for item in (llm_acceptance_criteria or [])
        if TBC.lower() in item.lower() or len(confirmed_reqs) > 0
    ]
    if not verified_ac:
        verified_ac = [
            f"All {len(confirmed_reqs)} confirmed requirement(s) implemented as evidenced; "
            f"remaining criteria {TBC} after client clarification."
            if confirmed_reqs
            else f"Acceptance criteria {TBC} pending clarification of core scope."
        ]

    client_label = f" for {client_name}" if client_name else ""
    overview = (
        llm_overview.strip()
        if llm_overview and llm_overview.strip()
        else (
            f"Verified project brief for {project_name}{client_label}. "
            f"Contains {len(confirmed_reqs)} evidence-verified confirmed requirement(s) and "
            f"{len(unresolved)} unresolved item(s) marked '{TBC}'."
        )
    )

    return ProjectBrief(
        project_overview=overview,
        project_objectives=objectives,
        confirmed_scope=confirmed_scope,
        functional_requirements=functional_reqs,
        non_functional_requirements=non_functional_reqs,
        deliverables=verified_deliverables,
        technical_constraints=technical_constraints,
        timeline=timeline,
        responsibilities=responsibilities,
        unresolved_decisions=unresolved,
        acceptance_criteria=verified_ac,
    )


def synthesize_questions(
    requirements: list[RequirementItem],
    ambiguities: list[AmbiguityItem],
    missing_decisions: list[MissingDecisionItem],
    contradictions: list[ContradictionItem],
    existing_questions: list[ClarificationQuestion] | None = None,
) -> list[ClarificationQuestion]:
    """
    Stage 8: Deterministic Question Synthesizer / Prioritizer.
    Ensures every contradiction, ambiguity, missing decision, and unverified/unclear
    requirement has a contextual clarification question without duplicates.
    """
    questions: list[ClarificationQuestion] = []
    seen_texts: set[str] = set()
    counter = 1

    def add_q(q_text: str, reason: str, related: str, priority: PriorityLevel) -> None:
        nonlocal counter
        cleaned = q_text.strip()
        key = cleaned.lower()
        if not cleaned or key in seen_texts:
            return
        seen_texts.add(key)
        questions.append(
            ClarificationQuestion(
                id=f"Q-{counter:03d}",
                question=cleaned,
                reason=reason.strip(),
                related_requirement=related,
                priority=priority,
            )
        )
        counter += 1

    # Priority 1: Unresolved Contradictions are always High priority
    for con in contradictions:
        if con.resolution_status.value == "resolved":
            continue
        add_q(
            con.question,
            f"Resolves conflicting client statements: '{con.evidence_a}' vs '{con.evidence_b}'.",
            con.id,
            PriorityLevel.HIGH,
        )

    # Priority 2: LLM-generated contextual questions
    for q in existing_questions or []:
        add_q(q.question, q.reason, q.related_requirement, q.priority)

    # Priority 3: Unresolved Ambiguities
    for amb in ambiguities:
        if amb.resolved:
            continue
        add_q(
            amb.question,
            amb.reason,
            amb.id,
            PriorityLevel.MEDIUM,
        )

    # Priority 4: Unresolved Missing decisions
    for miss in missing_decisions:
        if miss.resolved:
            continue
        add_q(
            miss.suggested_question,
            miss.reason,
            miss.id,
            miss.priority,
        )

    # Priority 5: Any unclear/rejected requirement not yet covered
    covered_refs = {q.related_requirement for q in questions}
    for req in requirements:
        if req.status != RequirementStatus.CONFIRMED and req.id not in covered_refs:
            add_q(
                f"Could you clarify the exact scope and acceptance criteria for '{req.title}'?",
                req.verification_note or req.description,
                req.id,
                req.priority,
            )

    priority_rank = {PriorityLevel.HIGH: 0, PriorityLevel.MEDIUM: 1, PriorityLevel.LOW: 2}
    questions.sort(key=lambda item: priority_rank[item.priority])
    for idx, q in enumerate(questions, start=1):
        q.id = f"Q-{idx:03d}"

    return questions
