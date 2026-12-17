from pathlib import Path
from typing import Dict, List, Optional, Tuple

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN
from pptx.util import Inches, Pt

from app.models.schemas import PresentationDeckOut, PptTemplateStyle


def _palette(style: PptTemplateStyle) -> Dict[str, RGBColor]:
    if style == "modern_indigo":
        return {
            "bg": RGBColor(248, 250, 252),
            "primary": RGBColor(30, 27, 75),
            "accent": RGBColor(79, 70, 229),
            "card_bg": RGBColor(238, 242, 255),
            "white": RGBColor(255, 255, 255),
            "text": RGBColor(30, 41, 59),
            "muted": RGBColor(100, 116, 139),
            "border": RGBColor(199, 210, 254),
        }
    # Default: Academic Review (Warm Cream, Deep Maroon & Burnt Orange)
    return {
        "bg": RGBColor(252, 249, 244),
        "primary": RGBColor(122, 28, 28),
        "accent": RGBColor(234, 88, 12),
        "card_bg": RGBColor(255, 243, 235),
        "white": RGBColor(255, 255, 255),
        "text": RGBColor(38, 38, 38),
        "muted": RGBColor(100, 100, 100),
        "border": RGBColor(234, 180, 150),
    }


def _set_bg(slide, color: RGBColor):
    bg = slide.background
    fill = bg.fill
    fill.solid()
    fill.fore_color.rgb = color


def _add_chrome(
    slide,
    pal: Dict[str, RGBColor],
    eyebrow: str,
    title: str,
    footer_left: str,
    slide_num: int,
):
    _set_bg(slide, pal["bg"])
    # Top accent bar
    bar = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0), Inches(0), Inches(13.333), Inches(0.07))
    bar.fill.solid()
    bar.fill.fore_color.rgb = pal["accent"]
    bar.line.fill.background()

    # Eyebrow
    eb_box = slide.shapes.add_textbox(Inches(0.55), Inches(0.32), Inches(10), Inches(0.3))
    eb_tf = eb_box.text_frame
    eb_tf.word_wrap = True
    p = eb_tf.paragraphs[0]
    p.text = eyebrow.upper()
    p.font.size = Pt(10)
    p.font.bold = True
    p.font.color.rgb = pal["accent"]

    # Heading
    h_box = slide.shapes.add_textbox(Inches(0.55), Inches(0.58), Inches(12.2), Inches(0.65))
    h_tf = h_box.text_frame
    h_tf.word_wrap = True
    hp = h_tf.paragraphs[0]
    hp.text = title
    hp.font.size = Pt(26)
    hp.font.bold = True
    hp.font.color.rgb = pal["primary"]

    # Footer
    f_left = slide.shapes.add_textbox(Inches(0.55), Inches(7.08), Inches(10.5), Inches(0.3))
    fl_p = f_left.text_frame.paragraphs[0]
    fl_p.text = footer_left
    fl_p.font.size = Pt(8.5)
    fl_p.font.color.rgb = pal["muted"]

    f_right = slide.shapes.add_textbox(Inches(12.0), Inches(7.08), Inches(0.8), Inches(0.3))
    fr_p = f_right.text_frame.paragraphs[0]
    fr_p.alignment = PP_ALIGN.RIGHT
    fr_p.text = f"{slide_num:02d}"
    fr_p.font.size = Pt(8.5)
    fr_p.font.color.rgb = pal["muted"]


def _add_card(
    slide,
    left: float,
    top: float,
    width: float,
    height: float,
    fill_color: RGBColor,
    border_color: Optional[RGBColor] = None,
    rounded: bool = True,
):
    shape_type = MSO_SHAPE.ROUNDED_RECTANGLE if rounded else MSO_SHAPE.RECTANGLE
    shape = slide.shapes.add_shape(shape_type, Inches(left), Inches(top), Inches(width), Inches(height))
    shape.fill.solid()
    shape.fill.fore_color.rgb = fill_color
    if border_color:
        shape.line.color.rgb = border_color
        shape.line.width = Pt(1.25)
    else:
        shape.line.fill.background()
    return shape


def _add_bullets(
    slide,
    left: float,
    top: float,
    width: float,
    height: float,
    heading: str,
    items: List[str],
    heading_color: RGBColor,
    text_color: RGBColor,
    numbered: bool = False,
):
    box = slide.shapes.add_textbox(Inches(left), Inches(top), Inches(width), Inches(height))
    tf = box.text_frame
    tf.word_wrap = True
    p0 = tf.paragraphs[0]
    p0.text = heading
    p0.font.size = Pt(14)
    p0.font.bold = True
    p0.font.color.rgb = heading_color
    p0.space_after = Pt(8)

    for idx, item in enumerate(items[:6], start=1):
        p = tf.add_paragraph()
        prefix = f"{idx}. " if numbered else "• "
        p.text = f"{prefix}{item}"
        p.font.size = Pt(11.5)
        p.font.color.rgb = text_color
        p.space_after = Pt(6)


def _add_arrow(slide, x1: float, y1: float, x2: float, y2: float, color: RGBColor):
    # Thin directional line using connector or slim rectangle + chevron-like visual
    dx = x2 - x1
    dy = y2 - y1
    if abs(dx) >= abs(dy):
        left = min(x1, x2)
        width = max(abs(dx), 0.05)
        bar = slide.shapes.add_shape(MSO_SHAPE.RIGHT_ARROW if dx >= 0 else MSO_SHAPE.LEFT_ARROW, Inches(left), Inches(y1 - 0.07), Inches(width), Inches(0.14))
    else:
        top = min(y1, y2)
        height = max(abs(dy), 0.05)
        bar = slide.shapes.add_shape(MSO_SHAPE.DOWN_ARROW if dy >= 0 else MSO_SHAPE.UP_ARROW, Inches(x1 - 0.07), Inches(top), Inches(0.14), Inches(height))
    bar.fill.solid()
    bar.fill.fore_color.rgb = color
    bar.line.fill.background()


def build_presentation_pptx(
    deck: PresentationDeckOut,
    output_path: str,
    custom_template_path: Optional[str] = None,
) -> str:
    Path(output_path).parent.mkdir(parents=True, exist_ok=True)
    pal = _palette(deck.template_style)

    if custom_template_path and Path(custom_template_path).exists():
        prs = Presentation(custom_template_path)
    else:
        prs = Presentation()
        prs.slide_width = Inches(13.333)
        prs.slide_height = Inches(7.5)

    blank_layout = prs.slide_layouts[6] if len(prs.slide_layouts) > 6 else prs.slide_layouts[-1]
    footer_left = f"{deck.institution.upper()} · {deck.department.upper()} · {deck.subtitle.upper()}"

    # 1. Title Slide
    s1 = prs.slides.add_slide(blank_layout)
    _set_bg(s1, pal["bg"])
    stripe = s1.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0), Inches(0), Inches(0.12), Inches(7.5))
    stripe.fill.solid()
    stripe.fill.fore_color.rgb = pal["primary"]
    stripe.line.fill.background()

    sub_box = s1.shapes.add_textbox(Inches(0.7), Inches(0.8), Inches(11.5), Inches(0.35))
    sp = sub_box.text_frame.paragraphs[0]
    sp.text = deck.subtitle.upper()
    sp.font.size = Pt(10.5)
    sp.font.bold = True
    sp.font.color.rgb = pal["accent"]

    t_box = s1.shapes.add_textbox(Inches(0.7), Inches(1.45), Inches(11.5), Inches(2.1))
    t_tf = t_box.text_frame
    t_tf.word_wrap = True
    tp = t_tf.paragraphs[0]
    tp.text = deck.title
    tp.font.size = Pt(34)
    tp.font.bold = True
    tp.font.color.rgb = pal["primary"]

    rule = s1.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0.7), Inches(3.65), Inches(1.1), Inches(0.06))
    rule.fill.solid()
    rule.fill.fore_color.rgb = pal["accent"]
    rule.line.fill.background()

    inst_box = s1.shapes.add_textbox(Inches(0.7), Inches(3.95), Inches(9), Inches(0.8))
    ip1 = inst_box.text_frame.paragraphs[0]
    ip1.text = deck.institution
    ip1.font.size = Pt(15)
    ip1.font.bold = True
    ip1.font.color.rgb = pal["primary"]
    ip2 = inst_box.text_frame.add_paragraph()
    ip2.text = deck.department
    ip2.font.size = Pt(13)
    ip2.font.color.rgb = pal["text"]

    _add_bullets(s1, 0.7, 5.1, 4.5, 1.4, "Presented by", [deck.presenters], pal["accent"], pal["text"])
    _add_bullets(s1, 5.4, 5.1, 4.5, 1.4, "Project Guide", [deck.project_guide], pal["accent"], pal["text"])

    kw_box = s1.shapes.add_textbox(Inches(0.7), Inches(6.85), Inches(11.5), Inches(0.35))
    kw_p = kw_box.text_frame.paragraphs[0]
    kw_p.text = " · ".join(k.upper() for k in deck.keywords[:5])
    kw_p.font.size = Pt(9.5)
    kw_p.font.color.rgb = pal["muted"]

    # 2. Index Slide
    s2 = prs.slides.add_slide(blank_layout)
    _add_chrome(s2, pal, "CONTENTS", "Index", footer_left, 2)
    index_items = [
        ("01", "Introduction"), ("02", "Literature Review"), ("03", "Problem Statement"),
        ("04", "Existing vs Proposed System"), ("05", "Objectives and Scope"), ("06", "Applications"),
        ("07", "Hardware & Software Requirements"), ("08", "Dataset Collection and Sources"), ("09", "Dataset Preprocessing & Split"),
        ("10", "Proposed Algorithm & Methodology"), ("11", "Mathematical Modelling"), ("12", "Block Diagram"),
        ("13", "System Flowchart"), ("14", "Selected References"),
    ]
    for idx, (num, label) in enumerate(index_items):
        col = idx % 3
        row = idx // 3
        x = 0.55 + col * 4.15
        y = 1.45 + row * 1.05
        _add_card(s2, x, y, 3.9, 0.85, pal["card_bg"], pal["border"])
        tb = s2.shapes.add_textbox(Inches(x + 0.18), Inches(y + 0.12), Inches(3.5), Inches(0.65))
        tb.text_frame.word_wrap = True
        p1 = tb.text_frame.paragraphs[0]
        p1.text = num
        p1.font.size = Pt(12)
        p1.font.bold = True
        p1.font.color.rgb = pal["accent"]
        p2 = tb.text_frame.add_paragraph()
        p2.text = label
        p2.font.size = Pt(11)
        p2.font.color.rgb = pal["text"]

    # 3. Introduction
    s3 = prs.slides.add_slide(blank_layout)
    _add_chrome(s3, pal, "01 · INTRODUCTION", "Introduction", footer_left, 3)
    _add_bullets(s3, 0.55, 1.5, 11.8, 2.5, "Research Context & Motivation", deck.introduction_points, pal["accent"], pal["text"])
    _add_bullets(s3, 0.55, 4.2, 11.8, 2.5, "Role of Proposed Approach", deck.introduction_role_points, pal["accent"], pal["text"])

    # 4. Literature Review Table
    s4 = prs.slides.add_slide(blank_layout)
    _add_chrome(s4, pal, "02 · LITERATURE REVIEW", "Literature Review", footer_left, 4)
    rows_data = deck.literature_review_rows[:5]
    table_shape = s4.shapes.add_table(len(rows_data) + 1, 4, Inches(0.55), Inches(1.45), Inches(12.2), Inches(5.1))
    tbl = table_shape.table
    headers = ["Study", "Approach", "Key findings", "Gap / relevance"]
    for c_idx, h in enumerate(headers):
        cell = tbl.cell(0, c_idx)
        cell.fill.solid()
        cell.fill.fore_color.rgb = pal["primary"]
        p = cell.text_frame.paragraphs[0]
        p.text = h
        p.font.size = Pt(11)
        p.font.bold = True
        p.font.color.rgb = pal["white"]
    for r_idx, row in enumerate(rows_data, start=1):
        vals = [row.study, row.approach, row.key_findings, row.gap_relevance]
        for c_idx, val in enumerate(vals):
            cell = tbl.cell(r_idx, c_idx)
            cell.fill.solid()
            cell.fill.fore_color.rgb = pal["white"] if r_idx % 2 == 1 else pal["card_bg"]
            p = cell.text_frame.paragraphs[0]
            p.text = val[:160]
            p.font.size = Pt(10)
            p.font.color.rgb = pal["text"]

    # 5. Problem Statement
    s5 = prs.slides.add_slide(blank_layout)
    _add_chrome(s5, pal, "03 · PROBLEM STATEMENT", "Problem Statement", footer_left, 5)
    _add_card(s5, 0.55, 1.5, 5.9, 2.7, pal["card_bg"], pal["border"])
    _add_bullets(s5, 0.78, 1.7, 5.4, 2.3, "Limitations of existing systems", deck.existing_limitations, pal["accent"], pal["text"])
    _add_card(s5, 6.85, 1.5, 5.9, 2.7, pal["card_bg"], pal["border"])
    _add_bullets(s5, 7.08, 1.7, 5.4, 2.3, "Gaps identified", deck.feedback_gaps, pal["accent"], pal["text"])
    _add_card(s5, 0.55, 4.55, 12.2, 2.1, pal["primary"], None)
    _add_bullets(s5, 0.85, 4.75, 11.6, 1.7, "PROPOSED PROBLEM", [deck.proposed_problem_statement], pal["card_bg"], pal["white"])

    # 6. Existing vs Proposed System
    s6 = prs.slides.add_slide(blank_layout)
    _add_chrome(s6, pal, "04 · COMPARISON", "Existing System vs Proposed System", footer_left, 6)
    _add_card(s6, 0.55, 1.5, 5.65, 5.1, pal["card_bg"], pal["border"])
    _add_bullets(s6, 0.85, 1.8, 5.05, 4.5, "Existing system", deck.existing_system_points, pal["primary"], pal["text"])
    _add_arrow(s6, 6.32, 4.05, 6.95, 4.05, pal["accent"])
    _add_card(s6, 7.1, 1.5, 5.65, 5.1, pal["white"], pal["accent"])
    _add_bullets(s6, 7.4, 1.8, 5.05, 4.5, "Proposed system", deck.proposed_system_points, pal["accent"], pal["text"])

    # 7. Objectives & Scope
    s7 = prs.slides.add_slide(blank_layout)
    _add_chrome(s7, pal, "05 · OBJECTIVES AND SCOPE", "Objectives and Scope", footer_left, 7)
    _add_card(s7, 0.55, 1.5, 5.8, 5.1, pal["card_bg"], pal["border"])
    _add_bullets(s7, 0.85, 1.8, 5.2, 4.5, "Objectives", deck.objectives, pal["accent"], pal["text"], numbered=True)
    _add_card(s7, 6.85, 1.5, 5.9, 5.1, pal["white"], pal["accent"])
    _add_bullets(s7, 7.15, 1.8, 5.3, 4.5, "Scope", deck.scope_points, pal["accent"], pal["text"])

    # 8. Applications
    s8 = prs.slides.add_slide(blank_layout)
    _add_chrome(s8, pal, "06 · APPLICATIONS", "Applications", footer_left, 8)
    apps = deck.applications[:5]
    for idx, app_item in enumerate(apps):
        x = 0.55 + idx * 2.48
        _add_card(s8, x, 1.65, 2.28, 4.7, pal["card_bg"], pal["border"])
        tb = s8.shapes.add_textbox(Inches(x + 0.16), Inches(1.9), Inches(1.96), Inches(4.2))
        tb.text_frame.word_wrap = True
        p0 = tb.text_frame.paragraphs[0]
        p0.text = f"{idx + 1:02d}"
        p0.font.size = Pt(18)
        p0.font.bold = True
        p0.font.color.rgb = pal["accent"]
        p0.space_after = Pt(10)
        p1 = tb.text_frame.add_paragraph()
        p1.text = app_item.title
        p1.font.size = Pt(12.5)
        p1.font.bold = True
        p1.font.color.rgb = pal["primary"]
        p1.space_after = Pt(8)
        p2 = tb.text_frame.add_paragraph()
        p2.text = app_item.description
        p2.font.size = Pt(10.5)
        p2.font.color.rgb = pal["text"]

    # 9. Hardware & Software Requirements
    s9 = prs.slides.add_slide(blank_layout)
    _add_chrome(s9, pal, "07 · REQUIREMENTS", "Hardware and Software Requirements", footer_left, 9)
    _add_card(s9, 0.55, 1.5, 5.8, 5.1, pal["card_bg"], pal["border"])
    _add_bullets(s9, 0.85, 1.8, 5.2, 4.5, "Hardware", deck.hardware_requirements, pal["accent"], pal["text"])
    _add_card(s9, 6.85, 1.5, 5.9, 5.1, pal["white"], pal["accent"])
    _add_bullets(s9, 7.15, 1.8, 5.3, 4.5, "Software", deck.software_requirements, pal["accent"], pal["text"])

    # 10. Dataset Collection and Sources
    s10 = prs.slides.add_slide(blank_layout)
    _add_chrome(s10, pal, "08 · DATASET SOURCES", "Dataset Collection and Sources", footer_left, 10)
    _add_card(s10, 0.55, 1.5, 5.85, 3.8, pal["card_bg"], pal["border"])
    _add_bullets(s10, 0.8, 1.75, 5.3, 3.4, deck.dataset_primary_title, deck.dataset_primary_points, pal["accent"], pal["text"])
    _add_card(s10, 6.85, 1.5, 5.9, 3.8, pal["white"], pal["accent"])
    _add_bullets(s10, 7.1, 1.75, 5.4, 3.4, deck.dataset_secondary_title, deck.dataset_secondary_points, pal["accent"], pal["text"])
    _add_card(s10, 0.55, 5.6, 12.2, 1.0, pal["primary"], None)
    _add_bullets(s10, 0.8, 5.75, 11.7, 0.75, "", [deck.dataset_note], pal["white"], pal["white"])

    # 11. Dataset Preprocessing & Split
    s11 = prs.slides.add_slide(blank_layout)
    _add_chrome(s11, pal, "09 · DATASET DETAILS", "Dataset Collection, Preprocessing & Split", footer_left, 11)
    _add_card(s11, 0.55, 1.5, 12.2, 5.1, pal["card_bg"], pal["border"])
    _add_bullets(s11, 0.85, 1.8, 11.5, 4.5, "Preprocessing Pipeline & Split Strategy", deck.preprocessing_points, pal["primary"], pal["text"])

    # 12. Proposed Algorithm & Methodology (Pipeline + Table)
    s12 = prs.slides.add_slide(blank_layout)
    _add_chrome(s12, pal, "10 · METHODOLOGY", "Proposed Algorithm and Methodology", footer_left, 12)
    pipe = deck.methodology_pipeline[:7]
    if pipe:
        box_w = 1.48
        gap = 0.28
        for idx, label in enumerate(pipe):
            x = 0.55 + idx * (box_w + gap)
            fill = pal["primary"] if idx == 0 else (pal["accent"] if idx == len(pipe) - 1 else pal["card_bg"])
            fg = pal["white"] if idx in (0, len(pipe) - 1) else pal["primary"]
            border = None if idx in (0, len(pipe) - 1) else pal["accent"]
            card = _add_card(s12, x, 1.42, box_w, 0.78, fill, border)
            tf = card.text_frame
            tf.word_wrap = True
            p = tf.paragraphs[0]
            p.alignment = PP_ALIGN.CENTER
            p.text = label
            p.font.size = Pt(9.5)
            p.font.bold = True
            p.font.color.rgb = fg
            if idx < len(pipe) - 1:
                _add_arrow(s12, x + box_w + 0.04, 1.81, x + box_w + gap - 0.04, 1.81, pal["accent"])

    steps = deck.methodology_steps[:7]
    if steps:
        m_table = s12.shapes.add_table(len(steps) + 1, 3, Inches(0.55), Inches(2.45), Inches(12.2), Inches(4.3)).table
        for c_idx, h in enumerate(["Step", "Tool / Technique", "Description"]):
            cell = m_table.cell(0, c_idx)
            cell.fill.solid()
            cell.fill.fore_color.rgb = pal["primary"]
            p = cell.text_frame.paragraphs[0]
            p.text = h
            p.font.size = Pt(10.5)
            p.font.bold = True
            p.font.color.rgb = pal["white"]
        for r_idx, row in enumerate(steps, start=1):
            for c_idx, val in enumerate([row.step, row.tool, row.description]):
                cell = m_table.cell(r_idx, c_idx)
                cell.fill.solid()
                cell.fill.fore_color.rgb = pal["white"] if r_idx % 2 == 1 else pal["card_bg"]
                p = cell.text_frame.paragraphs[0]
                p.text = val[:130]
                p.font.size = Pt(9.5)
                p.font.color.rgb = pal["text"]

    # 13. Mathematical Modelling
    s13 = prs.slides.add_slide(blank_layout)
    _add_chrome(s13, pal, "11 · MATHEMATICAL MODELLING", "Mathematical Modelling", footer_left, 13)
    _add_card(s13, 0.55, 1.5, 12.2, 1.4, pal["primary"], None)
    f_box = s13.shapes.add_textbox(Inches(0.8), Inches(1.8), Inches(11.7), Inches(0.8))
    fp = f_box.text_frame.paragraphs[0]
    fp.alignment = PP_ALIGN.CENTER
    fp.text = deck.math_formula
    fp.font.size = Pt(18)
    fp.font.bold = True
    fp.font.color.rgb = pal["white"]
    _add_bullets(s13, 0.65, 3.2, 11.8, 3.4, "Key Equations & Formulation", deck.math_points, pal["accent"], pal["text"])

    # 14. Block Diagram
    s14 = prs.slides.add_slide(blank_layout)
    _add_chrome(s14, pal, "12 · SYSTEM ARCHITECTURE", "Block Diagram", footer_left, 14)
    col_titles = ["INPUT & PRE-PROCESSING", "FEATURE & MODEL LAYER", "ASSESSMENT & OUTPUT"]
    cols_data = [deck.block_layer_1[:3], deck.block_layer_2[:3], deck.block_layer_3[:3]]
    for c_idx, (c_title, items) in enumerate(zip(col_titles, cols_data)):
        x = 0.55 + c_idx * 4.25
        hdr = s14.shapes.add_textbox(Inches(x), Inches(1.4), Inches(3.6), Inches(0.3))
        hp = hdr.text_frame.paragraphs[0]
        hp.text = c_title
        hp.font.size = Pt(10)
        hp.font.bold = True
        hp.font.color.rgb = pal["primary"]
        for r_idx, txt in enumerate(items):
            y = 1.85 + r_idx * 1.65
            is_first = c_idx == 0 and r_idx == 0
            is_last = c_idx == 2 and r_idx == len(items) - 1
            fill = pal["primary"] if is_first else (pal["accent"] if is_last else pal["card_bg"])
            fg = pal["white"] if (is_first or is_last) else pal["primary"]
            border = None if (is_first or is_last) else pal["accent"]
            card = _add_card(s14, x, y, 3.6, 1.05, fill, border)
            card.text_frame.word_wrap = True
            p = card.text_frame.paragraphs[0]
            p.alignment = PP_ALIGN.CENTER
            p.text = txt
            p.font.size = Pt(11.5)
            p.font.bold = True
            p.font.color.rgb = fg
            if r_idx < len(items) - 1:
                _add_arrow(s14, x + 1.8, y + 1.1, x + 1.8, y + 1.58, pal["accent"])
        if c_idx < 2:
            _add_arrow(s14, x + 3.68, 3.9, x + 4.18, 3.9, pal["accent"])

    # 15. System Flowchart
    s15 = prs.slides.add_slide(blank_layout)
    _add_chrome(s15, pal, "13 · FLOWCHART", deck.flowchart.title or "System Flowchart", footer_left, 15)
    nodes = deck.flowchart.nodes[:10]
    coords: List[Tuple[float, float]] = [
        (0.55, 1.85), (2.95, 1.85), (5.35, 1.85), (7.75, 1.85), (10.15, 1.85),
        (10.15, 3.75), (7.75, 3.75), (5.35, 3.75), (2.95, 3.75), (2.95, 5.55),
    ]
    for idx, node in enumerate(nodes):
        x, y = coords[idx]
        if node.kind in ("start", "end"):
            fill, fg, border, shp = pal["primary"], pal["white"], None, MSO_SHAPE.OVAL
        elif node.kind == "decision":
            fill, fg, border, shp = pal["white"], pal["accent"], pal["accent"], MSO_SHAPE.OVAL
        elif node.kind == "output":
            fill, fg, border, shp = pal["accent"], pal["white"], None, MSO_SHAPE.ROUNDED_RECTANGLE
        else:
            fill, fg, border, shp = pal["card_bg"], pal["primary"], pal["accent"], MSO_SHAPE.ROUNDED_RECTANGLE
        box = s15.shapes.add_shape(shp, Inches(x), Inches(y), Inches(2.05), Inches(1.05))
        box.fill.solid()
        box.fill.fore_color.rgb = fill
        if border:
            box.line.color.rgb = border
            box.line.width = Pt(1.5)
        else:
            box.line.fill.background()
        box.text_frame.word_wrap = True
        p = box.text_frame.paragraphs[0]
        p.alignment = PP_ALIGN.CENTER
        p.text = node.label
        p.font.size = Pt(10.5)
        p.font.bold = True
        p.font.color.rgb = fg

        if idx < len(nodes) - 1:
            nx, ny = coords[idx + 1]
            if abs(ny - y) < 0.2:
                if nx > x:
                    _add_arrow(s15, x + 2.1, y + 0.52, nx - 0.05, y + 0.52, pal["accent"])
                else:
                    _add_arrow(s15, x - 0.05, y + 0.52, nx + 2.1, y + 0.52, pal["accent"])
            else:
                _add_arrow(s15, x + 1.02, y + 1.1, x + 1.02, ny - 0.05, pal["accent"])

    # 16. Selected References
    s16 = prs.slides.add_slide(blank_layout)
    _add_chrome(s16, pal, "14 · REFERENCES", "Selected References", footer_left, 16)
    _add_bullets(s16, 0.55, 1.5, 12.2, 5.2, "Verified Sources", deck.references[:10], pal["primary"], pal["text"], numbered=True)

    # 17. Thank You
    s17 = prs.slides.add_slide(blank_layout)
    _set_bg(s17, pal["bg"])
    stripe2 = s17.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0), Inches(0), Inches(0.12), Inches(7.5))
    stripe2.fill.solid()
    stripe2.fill.fore_color.rgb = pal["primary"]
    stripe2.line.fill.background()
    ty_box = s17.shapes.add_textbox(Inches(0.8), Inches(2.4), Inches(11), Inches(1.2))
    typ = ty_box.text_frame.paragraphs[0]
    typ.text = "Thank You"
    typ.font.size = Pt(46)
    typ.font.bold = True
    typ.font.color.rgb = pal["primary"]
    sub_ty = s17.shapes.add_textbox(Inches(0.8), Inches(3.9), Inches(11), Inches(0.9))
    s1p = sub_ty.text_frame.paragraphs[0]
    s1p.text = "Any Questions?"
    s1p.font.size = Pt(22)
    s1p.font.color.rgb = pal["accent"]
    s2p = sub_ty.text_frame.add_paragraph()
    s2p.text = deck.title
    s2p.font.size = Pt(12)
    s2p.font.color.rgb = pal["muted"]

    prs.save(output_path)
    return output_path
