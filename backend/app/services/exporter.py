import re
from fpdf import FPDF
from app.schemas.analysis import ExportBriefRequest


def safe_filename(project_name: str, ext: str) -> str:
    slug = re.sub(r"[^a-zA-Z0-9_-]+", "-", project_name.strip().lower()).strip("-")
    slug = slug or "project-brief"
    return f"{slug}-brief.{ext}"


def render_markdown(payload: ExportBriefRequest) -> str:
    b = payload.brief
    lines: list[str] = [
        f"# Project Brief: {payload.project_name}",
        "",
    ]
    if payload.client_name:
        lines.append(f"**Client:** {payload.client_name}  ")
    if payload.analyzed_at:
        lines.append(f"**Generated:** {payload.analyzed_at}  ")
    lines.extend(["", "---", ""])

    def add_section(title: str, items: list[str] | str) -> None:
        lines.append(f"## {title}")
        lines.append("")
        if isinstance(items, str):
            lines.append(items or "To be confirmed")
        elif not items:
            lines.append("- To be confirmed")
        else:
            for item in items:
                lines.append(f"- {item}")
        lines.append("")

    add_section("1. Project Overview", b.project_overview)
    add_section("2. Project Objectives", b.project_objectives)
    add_section("3. Confirmed Scope", b.confirmed_scope)
    add_section("4. Functional Requirements", b.functional_requirements)
    add_section("5. Non-Functional Requirements", b.non_functional_requirements)
    add_section("6. Deliverables", b.deliverables)
    add_section("7. Technical Constraints", b.technical_constraints)
    add_section("8. Timeline", b.timeline)
    add_section("9. Responsibilities", b.responsibilities)
    add_section("10. Unresolved Decisions", b.unresolved_decisions)
    add_section("11. Acceptance Criteria", b.acceptance_criteria)

    if payload.deliverables:
        lines.append("## Deliverables Checklist")
        lines.append("")
        for d in payload.deliverables:
            box = "[x]" if d.completed else "[ ]"
            lines.append(f"- {box} **{d.title}** — {d.description}")
        lines.append("")

    if payload.questions:
        lines.append("## Client Clarification Questions")
        lines.append("")
        for q in payload.questions:
            lines.append(f"- **[{q.priority.value.upper()}] {q.id}:** {q.question}")
            lines.append(f"  - *Reason:* {q.reason} (Related: {q.related_requirement})")
        lines.append("")

    return "\n".join(lines).strip() + "\n"


def _latin1_safe(text: str) -> str:
    """
    FPDF built-in core fonts only support Latin-1 characters.
    Replace common typographic punctuation and transliterate/fallback unsupported
    Unicode gracefully so PDF export never crashes on Kannada/Telugu/Hindi/emoji.
    """
    replacements = {
        "\u2014": "-",
        "\u2013": "-",
        "\u2018": "'",
        "\u2019": "'",
        "\u201c": '"',
        "\u201d": '"',
        "\u2022": "*",
        "\u20b9": "INR ",
        "\u00a0": " ",
    }
    for k, v in replacements.items():
        text = text.replace(k, v)
    return text.encode("latin-1", errors="replace").decode("latin-1")


def render_pdf(payload: ExportBriefRequest) -> bytes:
    pdf = FPDF()
    pdf.set_margins(15, 15, 15)
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()

    def write_block(height: float, text: str) -> None:
        pdf.set_x(pdf.l_margin)
        pdf.multi_cell(pdf.epw, height, _latin1_safe(text))

    pdf.set_font("Helvetica", "B", 18)
    write_block(10, f"BriefReady AI - Project Brief: {payload.project_name}")
    pdf.ln(2)

    pdf.set_font("Helvetica", "", 10)
    meta_parts = []
    if payload.client_name:
        meta_parts.append(f"Client: {payload.client_name}")
    if payload.analyzed_at:
        meta_parts.append(f"Generated: {payload.analyzed_at}")
    if meta_parts:
        write_block(6, " | ".join(meta_parts))
        pdf.ln(4)

    b = payload.brief
    sections: list[tuple[str, list[str] | str]] = [
        ("1. Project Overview", b.project_overview),
        ("2. Project Objectives", b.project_objectives),
        ("3. Confirmed Scope", b.confirmed_scope),
        ("4. Functional Requirements", b.functional_requirements),
        ("5. Non-Functional Requirements", b.non_functional_requirements),
        ("6. Deliverables", b.deliverables),
        ("7. Technical Constraints", b.technical_constraints),
        ("8. Timeline", b.timeline),
        ("9. Responsibilities", b.responsibilities),
        ("10. Unresolved Decisions", b.unresolved_decisions),
        ("11. Acceptance Criteria", b.acceptance_criteria),
    ]

    for heading, content in sections:
        pdf.set_font("Helvetica", "B", 12)
        write_block(7, heading)
        pdf.set_font("Helvetica", "", 10)
        if isinstance(content, str):
            write_block(5.5, content or "To be confirmed")
        elif not content:
            write_block(5.5, "- To be confirmed")
        else:
            for item in content:
                write_block(5.5, f"- {item}")
        pdf.ln(3)

    if payload.questions:
        pdf.set_font("Helvetica", "B", 12)
        write_block(7, "Client Clarification Questions")
        pdf.set_font("Helvetica", "", 10)
        for q in payload.questions:
            write_block(5.5, f"- [{q.priority.value.upper()}] {q.question} (Reason: {q.reason})")

    pdf_bytes = pdf.output()
    if isinstance(pdf_bytes, (bytes, bytearray)):
        return bytes(pdf_bytes)
    return str(pdf_bytes).encode("latin-1")
