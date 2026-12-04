import base64
from io import BytesIO
from xml.sax.saxutils import escape
from datetime import datetime

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
    KeepTogether,
    Image
)


def generate_accessibility_pdf(scan_data):
    """
    Generate a PDF accessibility report from scan results.
    Returns the PDF as bytes.
    """

    buffer = BytesIO()

    document = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=18 * mm,
        leftMargin=18 * mm,
        topMargin=18 * mm,
        bottomMargin=18 * mm
    )

    styles = getSampleStyleSheet()

    title_style = ParagraphStyle(
        "ReportTitle",
        parent=styles["Title"],
        alignment=TA_CENTER,
        textColor=colors.HexColor("#17365D"),
        spaceAfter=12
    )

    heading_style = ParagraphStyle(
        "SectionHeading",
        parent=styles["Heading2"],
        textColor=colors.HexColor("#17365D"),
        spaceBefore=12,
        spaceAfter=7
    )

    body_style = styles["BodyText"]

    small_style = ParagraphStyle(
        "SmallText",
        parent=body_style,
        fontSize=8,
        leading=11,
        wordWrap="CJK"
    )

    story = []

    def safe_text(value):
        if value is None:
            return "Not available"
        if isinstance(value, (dict, list)):
            value = str(value)
        return escape(str(value))

    def add_paragraph(label, value):
        story.append(
            Paragraph(
                f"<b>{safe_text(label)}:</b> {safe_text(value)}",
                body_style
            )
        )
        story.append(Spacer(1, 5))

    # Report title
    story.append(
        Paragraph("Website Accessibility Report", title_style)
    )

    story.append(
        Paragraph(
            f"Generated on: {datetime.now().strftime('%d %B %Y, %I:%M %p')}",
            body_style
        )
    )

    story.append(Spacer(1, 15))

    # Website details
    story.append(Paragraph("1. Website Details", heading_style))

    add_paragraph("Website URL", scan_data.get("url", "Not available"))
    add_paragraph("Scoring source", scan_data.get("scoring_source", "Not available"))

    # Accessibility score
    story.append(Paragraph("2. Accessibility Score", heading_style))

    score = scan_data.get(
        "accessibility_score",
        scan_data.get("score", "Not available")
    )

    add_paragraph("Accessibility score", score)
    add_paragraph("Total issues", scan_data.get("total_issues", 0))

    # Severity breakdown
    story.append(Paragraph("3. Severity Breakdown", heading_style))

    severity_counts = scan_data.get("severity_counts", {})

    severity_data = [
        ["Severity", "Number of issues"],
        ["Critical", severity_counts.get("critical", 0)],
        ["Serious", severity_counts.get("serious", 0)],
        ["Moderate", severity_counts.get("moderate", 0)],
        ["Minor", severity_counts.get("minor", 0)]
    ]

    severity_table = Table(
        severity_data,
        colWidths=[75 * mm, 75 * mm]
    )

    severity_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#17365D")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
        ("PADDING", (0, 0), (-1, -1), 7),
        ("ALIGN", (1, 1), (1, -1), "CENTER")
    ]))

    story.append(severity_table)

    # WCAG summary
    story.append(Paragraph("4. WCAG Compliance Summary", heading_style))

    wcag_summary = scan_data.get(
        "wcag_summary",
        scan_data.get("wcag_compliance", "Not available")
    )

    if isinstance(wcag_summary, list):
        for item in wcag_summary:
            story.append(Paragraph(f"- {safe_text(item)}", body_style))
            story.append(Spacer(1, 4))
    else:
        add_paragraph("WCAG summary", wcag_summary)

    # Detailed issues
    story.append(Paragraph("5. Detailed Accessibility Issues", heading_style))

    issues = scan_data.get("issues", [])

    if not issues:
        story.append(
            Paragraph("No accessibility issues were reported.", body_style)
        )
    else:
        for index, issue in enumerate(issues, start=1):

            if not isinstance(issue, dict):
                issue = {"description": str(issue)}

            issue_title = (
                issue.get("type")
                or issue.get("rule")
                or issue.get("id")
                or issue.get("description")
                or f"Issue {index}"
            )

            issue_parts = [
                Paragraph(
                    f"<b>{index}. {safe_text(issue_title)}</b>",
                    body_style
                ),
                Paragraph(
                    f"<b>Severity:</b> {safe_text(issue.get('severity'))}",
                    small_style
                ),
                Paragraph(
                    f"<b>Description:</b> {safe_text(issue.get('description', issue.get('message', 'Not available')))}",
                    small_style
                ),
                Paragraph(
                    f"<b>WCAG:</b> {safe_text(issue.get('wcag', issue.get('wcag_criteria', 'Not available')))}",
                    small_style
                ),
                Paragraph(
                    f"<b>Affected element:</b> {safe_text(issue.get('element', issue.get('selector', 'Not available')))}",
                    small_style
                ),
                Paragraph(
                    f"<b>Suggested fix:</b> {safe_text(issue.get('suggestion', issue.get('recommendation', issue.get('fix', 'Not available'))))}",
                    small_style
                ),
                Spacer(1, 10)
            ]

            story.append(KeepTogether(issue_parts))

    document.build(story)

    pdf_bytes = buffer.getvalue()
    buffer.close()

    return pdf_bytes

def generate_auto_fix_pdf(auto_fix_data):
    buffer = BytesIO()

    document = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=20 * mm,
        leftMargin=20 * mm,
        topMargin=20 * mm,
        bottomMargin=20 * mm
    )

    styles = getSampleStyleSheet()
    story = []

    title_style = ParagraphStyle(
        "AutoFixTitle",
        parent=styles["Title"],
        alignment=TA_CENTER,
        textColor=colors.HexColor("#2563eb")
    )

    story.append(Paragraph("Accessibility Auto-Fix Report", title_style))
    story.append(Spacer(1, 15))

    url = escape(str(auto_fix_data.get("url", "N/A")))
    story.append(Paragraph(f"<b>Website:</b> {url}", styles["Normal"]))
    story.append(Paragraph(
        f"<b>Report Date:</b> {datetime.now().strftime('%d-%m-%Y %H:%M')}",
        styles["Normal"]
    ))
    story.append(Spacer(1, 15))

    # Score comparison
    original_score = auto_fix_data.get("original_score", "N/A")
    corrected_score = auto_fix_data.get("corrected_score", "N/A")

    story.append(Paragraph("Accessibility Score Comparison", styles["Heading2"]))

    score_data = [
        ["Original Score", "Corrected Score", "Improvement"],
        [
            str(original_score),
            str(corrected_score),
            str(
                corrected_score - original_score
                if isinstance(original_score, (int, float))
                and isinstance(corrected_score, (int, float))
                else "N/A"
            )
        ]
    ]

    score_table = Table(score_data, colWidths=[55 * mm] * 3)
    score_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#dbeafe")),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
        ("PADDING", (0, 0), (-1, -1), 8),
        ("ALIGN", (0, 0), (-1, -1), "CENTER")
    ]))
    story.append(score_table)
    story.append(Spacer(1, 15))

    # Severity comparison
    story.append(Paragraph("Issues by Severity", styles["Heading2"]))

    original_counts = auto_fix_data.get("original_severity_counts", {})
    corrected_counts = auto_fix_data.get("corrected_severity_counts", {})

    severity_data = [["Severity", "Original", "Corrected"]]

    for severity in ["critical", "serious", "moderate", "minor"]:
        severity_data.append([
            severity.capitalize(),
            str(original_counts.get(severity, "N/A")),
            str(corrected_counts.get(severity, "N/A"))
        ])

    severity_table = Table(severity_data, colWidths=[60 * mm] * 3)
    severity_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#dbeafe")),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
        ("PADDING", (0, 0), (-1, -1), 7)
    ]))
    story.append(severity_table)
    story.append(Spacer(1, 15))

    # Automatically fixed issues
    story.append(Paragraph("Automatically Fixed Issues", styles["Heading2"]))

    fixed_issues = auto_fix_data.get("fixed_issues", [])

    if fixed_issues:
        for item in fixed_issues:
            issue = escape(str(item.get("issue", "Accessibility issue")))
            fix = escape(str(item.get("fix", "Correction applied")))

            story.append(Paragraph(f"<b>{issue}</b>", styles["Normal"]))
            story.append(Paragraph(f"Correction: {fix}", styles["Normal"]))
            story.append(Spacer(1, 8))
    else:
        story.append(Paragraph("No automatic corrections recorded.", styles["Normal"]))

    story.append(Spacer(1, 12))

    # Manual issues
    story.append(Paragraph("Issues Requiring Manual Attention", styles["Heading2"]))

    manual_issues = auto_fix_data.get("manual_issues", [])

    if manual_issues:
        for item in manual_issues:
            issue = escape(str(item.get("issue", "Accessibility issue")))
            element = escape(str(item.get("element", "Not specified")))
            recommendation = escape(
                str(item.get("recommendation", "Please review manually."))
            )

            story.append(Paragraph(f"<b>{issue}</b>", styles["Normal"]))
            story.append(Spacer(1, 4))
            story.append(Paragraph(f"<b>Affected HTML element:</b><br/>{element}",styles["Code"]))
            story.append(Spacer(1, 5))
            story.append(Paragraph(
                f"Recommendation: {recommendation}",
                styles["Normal"]
            ))
            story.append(Spacer(1, 8))
    else:
        story.append(Paragraph("No manual issues recorded.", styles["Normal"]))

    # Screenshots
    for heading, key in [
        ("Original Website Screenshot", "before_screenshot"),
        ("Corrected Website Screenshot", "after_screenshot")
    ]:
        screenshot = auto_fix_data.get(key)

        if screenshot:
            story.append(Spacer(1, 15))
            story.append(Paragraph(heading, styles["Heading2"]))

            try:
                image_bytes = base64.b64decode(screenshot)
                image_buffer = BytesIO(image_bytes)
                img = Image(image_buffer)
                img._restrictSize(170 * mm, 100 * mm)
                story.append(img)
            except Exception:
                story.append(Paragraph(
                    "Screenshot could not be added to this report.",
                    styles["Normal"]
                ))

    document.build(story)

    pdf_bytes = buffer.getvalue()
    buffer.close()

    return pdf_bytes
