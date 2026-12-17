from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


def _safe_text(val: Any) -> str:
    return escape(str(val or "")).replace("\n", "<br/>")


def _draw_page_number(canvas, doc):
    canvas.saveState()
    canvas.setFont("Helvetica", 8.5)
    canvas.setFillColor(colors.HexColor("#64748B"))
    canvas.drawString(0.75 * inch, 0.45 * inch, "LiteraMind AI · Academic Research Report")
    canvas.drawRightString(
        LETTER[0] - 0.75 * inch,
        0.45 * inch,
        f"Page {doc.page}",
    )
    canvas.restoreState()


def build_pdf_report(
    output_path: str,
    title: str,
    report_type: str,
    content: Dict[str, Any],
) -> str:
    Path(output_path).parent.mkdir(parents=True, exist_ok=True)
    doc = SimpleDocTemplate(
        output_path,
        pagesize=LETTER,
        leftMargin=0.75 * inch,
        rightMargin=0.75 * inch,
        topMargin=0.8 * inch,
        bottomMargin=0.75 * inch,
        title=title,
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "LMTitle",
        parent=styles["Heading1"],
        fontName="Helvetica-Bold",
        fontSize=18,
        leading=24,
        textColor=colors.HexColor("#0F172A"),
        spaceAfter=6,
    )
    meta_style = ParagraphStyle(
        "LMMeta",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9,
        textColor=colors.HexColor("#4F46E5"),
        spaceAfter=16,
    )
    h2_style = ParagraphStyle(
        "LMH2",
        parent=styles["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=12.5,
        leading=17,
        textColor=colors.HexColor("#1E293B"),
        spaceBefore=12,
        spaceAfter=5,
    )
    body_style = ParagraphStyle(
        "LMBody",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=10,
        leading=15,
        textColor=colors.HexColor("#334155"),
        spaceAfter=8,
    )
    cell_style = ParagraphStyle(
        "LMCell",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=8.5,
        leading=12,
        textColor=colors.HexColor("#1E293B"),
    )

    story: List[Any] = [
        Paragraph(_safe_text(title), title_style),
        Paragraph(
            f"Report Type: {_safe_text(report_type.replace('_', ' ').title())}  |  "
            f"Generated: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}",
            meta_style,
        ),
    ]

    if report_type == "summary":
        story.append(Paragraph("Overview", h2_style))
        story.append(Paragraph(_safe_text(content.get("overview", "")), body_style))
        for key, label in [
            ("research_objective", "Research Objective"),
            ("problem_statement", "Problem Statement"),
            ("proposed_method", "Proposed Method"),
            ("dataset", "Dataset"),
            ("results", "Results"),
            ("limitations", "Limitations"),
            ("future_scope", "Future Scope"),
        ]:
            story.append(Paragraph(label, h2_style))
            story.append(Paragraph(_safe_text(content.get(key, "")), body_style))

        m_steps = content.get("methodology_steps", [])
        if m_steps:
            story.append(Paragraph("Proposed Algorithm & Methodology Steps", h2_style))
            m_rows = [
                [
                    Paragraph("<b>Step</b>", cell_style),
                    Paragraph("<b>Tool / Technique</b>", cell_style),
                    Paragraph("<b>Description</b>", cell_style),
                ]
            ]
            for st in m_steps:
                m_rows.append(
                    [
                        Paragraph(_safe_text(st.get("step", "")), cell_style),
                        Paragraph(_safe_text(st.get("tool", "")), cell_style),
                        Paragraph(_safe_text(st.get("description", "")), cell_style),
                    ]
                )
            m_table = Table(m_rows, colWidths=[1.8 * inch, 1.9 * inch, 3.3 * inch], repeatRows=1)
            m_table.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#7A1C1C")),
                        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                        ("VALIGN", (0, 0), (-1, -1), "TOP"),
                        ("TOPPADDING", (0, 0), (-1, -1), 6),
                        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                    ]
                )
            )
            story.append(m_table)
            story.append(Spacer(1, 10))

        citations = content.get("citations", [])
        if citations:
            story.append(Paragraph("Supporting Citations", h2_style))
            for idx, cit in enumerate(citations, start=1):
                story.append(
                    Paragraph(
                        f"[{idx}] <b>{_safe_text(cit.get('paper_title'))}</b> "
                        f"(p. {cit.get('page_number')}): {_safe_text(cit.get('excerpt'))}",
                        body_style,
                    )
                )

    elif report_type == "comparison":
        papers = content.get("papers", [])
        if papers:
            story.append(Paragraph("Comparative Matrix", h2_style))
            header = [Paragraph("<b>Attribute</b>", cell_style)] + [
                Paragraph(f"<b>{_safe_text(p.get('paper_title', ''))}</b>", cell_style)
                for p in papers
            ]
            rows = [header]
            attrs = [
                ("Year", lambda p: p.get("publication_year") or "—"),
                ("Objective", lambda p: p.get("research_objective", "")),
                ("Methodology", lambda p: p.get("methodology", "")),
                ("Dataset", lambda p: p.get("dataset", "")),
                ("Algorithms", lambda p: p.get("algorithms_used", "")),
                ("Metrics", lambda p: p.get("evaluation_metrics", "")),
                ("Findings", lambda p: p.get("key_findings", "")),
                ("Limitations", lambda p: p.get("limitations", "")),
            ]
            for label, getter in attrs:
                rows.append(
                    [Paragraph(f"<b>{_safe_text(label)}</b>", cell_style)]
                    + [Paragraph(_safe_text(getter(p)), cell_style) for p in papers]
                )

            col_width = (LETTER[0] - 1.5 * inch) / (len(papers) + 1)
            table = Table(rows, colWidths=[col_width] * (len(papers) + 1), repeatRows=1)
            table.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#EEF2FF")),
                        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                        ("VALIGN", (0, 0), (-1, -1), "TOP"),
                        ("TOPPADDING", (0, 0), (-1, -1), 6),
                        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                    ]
                )
            )
            story.append(table)
            story.append(Spacer(1, 12))

        summary = content.get("summary", {})
        if summary:
            story.append(Paragraph("AI Synthesis", h2_style))
            story.append(Paragraph(_safe_text(summary.get("narrative", "")), body_style))
            for key, label in [
                ("similarities", "Similarities"),
                ("differences", "Differences"),
                ("strengths", "Strengths"),
                ("weaknesses", "Weaknesses"),
            ]:
                items = summary.get(key, [])
                if items:
                    story.append(Paragraph(label, h2_style))
                    for item in items:
                        story.append(Paragraph(f"• {_safe_text(item)}", body_style))

    elif report_type == "literature_review":
        for key, label in [
            ("introduction", "1. Introduction"),
            ("background", "2. Background"),
            ("literature_review", "3. Literature Review"),
            ("comparative_analysis", "4. Comparative Analysis"),
            ("research_trends", "5. Research Trends"),
            ("research_gaps", "6. Research Gaps"),
            ("conclusion", "7. Conclusion"),
        ]:
            story.append(Paragraph(label, h2_style))
            story.append(Paragraph(_safe_text(content.get(key, "")), body_style))

        refs = content.get("references", [])
        if refs:
            story.append(Paragraph("8. References", h2_style))
            for ref in refs:
                story.append(Paragraph(_safe_text(ref), body_style))

    elif report_type == "research_gap":
        notice = content.get("hypothesis_notice", "")
        if notice:
            story.append(Paragraph(f"<i>Note: {_safe_text(notice)}</i>", body_style))

        topics = content.get("commonly_studied_topics", [])
        if topics:
            story.append(Paragraph("Commonly Studied Topics", h2_style))
            story.append(Paragraph(_safe_text(", ".join(topics)), body_style))

        for key, label in [
            ("underexplored_areas", "Underexplored Areas"),
            ("limitations_across_papers", "Limitations Across Papers"),
            ("conflicting_findings", "Conflicting Findings"),
            ("future_directions", "Potential Future Research Directions"),
        ]:
            items = content.get(key, [])
            if items:
                story.append(Paragraph(label, h2_style))
                for item in items:
                    refs = ", ".join(item.get("supporting_papers", []))
                    story.append(
                        Paragraph(
                            f"<b>{_safe_text(item.get('title'))}</b> "
                            f"(AI-Generated Hypothesis)<br/>"
                            f"{_safe_text(item.get('description'))}<br/>"
                            f"<i>Direction:</i> {_safe_text(item.get('suggested_direction'))}<br/>"
                            f"<i>Supporting Papers:</i> {_safe_text(refs)}",
                            body_style,
                        )
                    )

    doc.build(story, onFirstPage=_draw_page_number, onLaterPages=_draw_page_number)
    return output_path
