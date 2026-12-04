
from typing import Any, Dict
from fastapi.responses import StreamingResponse
from report_generator import generate_auto_fix_pdf

from io import BytesIO
from typing import Any, Dict

import requests
from auto_fixer import auto_fix_html

import base64
from playwright.sync_api import sync_playwright

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, HttpUrl

from scanner import scan_website
from axe_scanner import run_axe_scan, run_axe_scan_html
from report_generator import generate_accessibility_pdf

from database import (
    initialize_database,
    save_scan,
    get_all_scans,
    get_scan_by_id,
    delete_scan,
    clear_all_scans,
)


app = FastAPI(
    title="Digital Accessibility Evaluator",
    description="WCAG-based website accessibility analysis",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
  allow_origins=[
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5174",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ScanRequest(BaseModel):
    url: HttpUrl


@app.on_event("startup")
def startup_event():
    initialize_database()


def scan_succeeded(result: Any) -> bool:
    if not isinstance(result, dict):
        return False

    if result.get("scan_success") is False:
        return False

    if result.get("error"):
        return False

    return True


def get_issue_severity(issue: Dict[str, Any]) -> str:
    severity = str(
        issue.get("impact")
        or issue.get("severity")
        or "moderate"
    ).lower()

    allowed = ["critical", "serious", "moderate", "minor"]

    if severity not in allowed:
        return "moderate"

    return severity


def normalize_issues(issues):
    normalized = []

    for issue in issues or []:
        if not isinstance(issue, dict):
            continue

        item = dict(issue)

        nodes = item.get("nodes", [])

        if isinstance(nodes, list):
            item["affected_count"] = len(nodes)
        else:
            item["affected_count"] = int(
                item.get("affected_count", 1) or 1
            )

        item["severity"] = get_issue_severity(item)

        item["rule_id"] = (
            item.get("id")
            or item.get("rule_id")
            or item.get("type")
            or "unknown-rule"
        )

        normalized.append(item)

    return normalized


def get_unique_rules(issues):
    unique = {}

    severity_rank = {
        "critical": 4,
        "serious": 3,
        "moderate": 2,
        "minor": 1,
    }

    for issue in issues:

        rule_id = str(
            issue.get("rule_id")
            or issue.get("id")
            or issue.get("type")
            or "unknown-rule"
        )

        current = unique.get(rule_id)

        if current is None:
            unique[rule_id] = issue

        elif severity_rank[issue["severity"]] > severity_rank[
            current["severity"]
        ]:
            unique[rule_id] = issue

    return list(unique.values())


def get_severity_counts(issues):
    counts = {
        "critical": 0,
        "serious": 0,
        "moderate": 0,
        "minor": 0,
    }

    unique_issues = get_unique_rules(issues)

    for issue in unique_issues:
        severity = issue["severity"]

        if severity in counts:
            counts[severity] += 1

    return counts


def get_affected_element_count(issues):
    return sum(
        int(issue.get("affected_count", 1) or 1)
        for issue in issues
    )


def calculate_score(severity_counts):
    penalty = (
        severity_counts["critical"] * 8
        + severity_counts["serious"] * 5
        + severity_counts["moderate"] * 3
        + severity_counts["minor"] * 1
    )

    return max(0, min(100, 100 - penalty))


def get_score_status(score):
    if score >= 90:
        return "Good"

    elif score >= 75:
        return "Needs Improvement"

    elif score >= 50:
        return "Poor"

    return "Critical"


@app.get("/")
def home():
    return {
        "message": "Digital Accessibility Evaluator API is running."
    }


@app.post("/scan")
def scan_url(request: ScanRequest):

    url = str(request.url)

    # Run axe-core first.
    try:
        axe_result = run_axe_scan(url)

    except Exception as error:
        axe_result = {
            "scan_success": False,
            "access_blocked": False,
            "error": str(error),
            "violations": [],
            "passes": [],
            "incomplete": [],
        }

    # IMPORTANT:
    # Never calculate a score from a security-block page.
    if (
        isinstance(axe_result, dict)
        and axe_result.get("access_blocked") is True
    ):
        raise HTTPException(
            status_code=422,
            detail=(
                "Scan incomplete: The website returned a security-block "
                "page instead of its actual content. No reliable "
                "accessibility score is available. Try again later."
            ),
        )

    # Run the custom scanner.
    try:
        custom_result = scan_website(url)

    except Exception as error:
        custom_result = {
            "scan_success": False,
            "error": str(error),
            "issues": [],
        }

    if (
        isinstance(custom_result, dict)
        and custom_result.get("access_blocked") is True
    ):
        raise HTTPException(
            status_code=422,
            detail=(
                "Scan incomplete: The website blocked automated access. "
                "No reliable accessibility score is available."
            ),
        )

    # Select the successful scanner's findings.
    if scan_succeeded(axe_result):
        raw_issues = axe_result.get("violations", [])
        scoring_source = "axe-core"

    elif scan_succeeded(custom_result):
        raw_issues = custom_result.get("issues", [])
        scoring_source = "custom"

    else:
        raise HTTPException(
            status_code=502,
            detail=(
                "The website could not be scanned successfully. "
                "Please check the URL and try again."
            ),
        )

    # Normalize all findings.
    normalized_issues = normalize_issues(raw_issues)

    # Count each accessibility rule once.
    unique_issues = get_unique_rules(normalized_issues)

    severity_counts = get_severity_counts(normalized_issues)

    score = calculate_score(severity_counts)

    status = get_score_status(score)

    structural_warnings = []

    if isinstance(custom_result, dict):
        warnings = custom_result.get(
            "structural_warnings", []
        )

        if isinstance(warnings, list):
            structural_warnings = warnings

    result = {
        "url": url,

        "total_issues": len(unique_issues),

        "total_rules": len(unique_issues),

        "affected_elements": get_affected_element_count(
            normalized_issues
        ),

        "accessibility_score": score,

        "score_status": status,

        "scoring_source": scoring_source,

        "severity_counts": severity_counts,

        "issues": unique_issues,

        "structural_warnings": structural_warnings,

        "structural_warning_count": len(
            structural_warnings
        ),

        "custom_scan": custom_result,

        "axe_scan": axe_result,
    }

    # Save only successful scans.
    save_scan(result)

    return result
@app.get("/history")
def history():
    return get_all_scans()

@app.get("/history/{scan_id}")
def get_one_scan(scan_id: int):
    scan = get_scan_by_id(scan_id)

    if scan is None:
        raise HTTPException(
            status_code=404,
            detail="Scan not found."
        )

    return scan

def capture_before_after_screenshots(url: str, corrected_html: str):
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)

        page = browser.new_page(
            viewport={"width": 1440, "height": 1000}
        )

        # Capture the original website
        page.goto(url, wait_until="domcontentloaded", timeout=30000)
        before_image = page.screenshot(full_page=True)

        # Load the corrected HTML on the same website URL
        page.set_content(
            corrected_html,
            wait_until="domcontentloaded",
            timeout=30000
        )
        after_image = page.screenshot(full_page=True)

        browser.close()

    return {
        "before_screenshot": base64.b64encode(before_image).decode("utf-8"),
        "after_screenshot": base64.b64encode(after_image).decode("utf-8")
    }
@app.post("/auto-fix")
def auto_fix_website(request: ScanRequest):

    url = str(request.url)

    try:
        response = requests.get(
            url,
            timeout=20,
            headers={"User-Agent": "Mozilla/5.0"}
        )

        response.raise_for_status()

        content_type = response.headers.get(
            "content-type", ""
        ).lower()

        if "text/html" not in content_type:
            raise HTTPException(
                status_code=422,
                detail="The URL did not return an HTML webpage."
            )
        

        html = response.text

        # Automatically correct the HTML
        result = auto_fix_html(html)

        # Scan the corrected HTML
        corrected_scan = run_axe_scan_html(
            result["corrected_html"]
        )

        corrected_violations = corrected_scan.get(
            "violations", []
        )

        corrected_severity_counts = {
            "critical": 0,
            "serious": 0,
            "moderate": 0,
            "minor": 0
        }

        for issue in corrected_violations:
            severity = get_issue_severity(issue)
            corrected_severity_counts[severity] += 1

        corrected_score = calculate_score(
            corrected_severity_counts
        )

        # Capture before and after screenshots
        screenshots = capture_before_after_screenshots(
            url,
            result["corrected_html"]
        )

        return {
            "url": url,
            "success": True,
            "original_html": html,
            "corrected_html": result["corrected_html"],
            "corrected_scan": corrected_scan,
            "corrected_score": corrected_score,
            "corrected_severity_counts": corrected_severity_counts,
            "before_screenshot": screenshots["before_screenshot"],
            "after_screenshot": screenshots["after_screenshot"],
            "fixed_issues": result["fixed_issues"],
            "manual_issues": result["manual_issues"],
            "total_fixed": result["total_fixed"],
            "total_manual": result["total_manual"]
        }

    except HTTPException:
        raise

    except requests.RequestException as error:
        raise HTTPException(
            status_code=502,
            detail=f"Could not retrieve website: {str(error)}"
        )

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Automatic correction failed: {str(error)}"
        )

@app.post("/auto-fix-report")
def download_auto_fix_report(data: Dict[str, Any]):
    try:
        pdf_bytes = generate_auto_fix_pdf(data)

        return StreamingResponse(
            BytesIO(pdf_bytes),
            media_type="application/pdf",
            headers={
                "Content-Disposition": "attachment; filename=accessibility_auto_fix_report.pdf"
            }
        )

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Could not generate PDF report: {str(error)}"
        )
