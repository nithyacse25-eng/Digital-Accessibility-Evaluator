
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
    KeepTogether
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
