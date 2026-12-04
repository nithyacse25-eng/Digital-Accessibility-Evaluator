


from playwright.sync_api import sync_playwright, TimeoutError as PlaywrightTimeoutError
from axe_playwright_python.sync_playwright import Axe


# ---------------------------------------------------------
# RULE-SPECIFIC ACCESSIBILITY RECOMMENDATIONS
# ---------------------------------------------------------

RECOMMENDATIONS = {
    "aria-dialog-name": {
        "problem": "The dialog does not have an accessible name.",
        "why_it_matters": (
            "Screen-reader users may not understand the purpose "
            "of the popup or dialog."
        ),
        "recommendation": (
            "Add an aria-label or aria-labelledby attribute to "
            "the dialog. The label should clearly describe the "
            "purpose of the popup."
        ),
        "fix_example": (
            '<div role="dialog"\n'
            '     aria-label="Newsletter subscription"\n'
            '     aria-modal="false">\n'
            '    <!-- Dialog content -->\n'
            '</div>'
        ),
    },

    "color-contrast": {
        "problem": (
            "Text does not have sufficient contrast against "
            "its background."
        ),
        "why_it_matters": (
            "People with low vision or color-vision deficiencies "
            "may struggle to read the text."
        ),
        "recommendation": (
            "Change the text or background color to achieve "
            "at least a 4.5:1 contrast ratio for normal-sized "
            "text. Large text generally requires at least 3:1."
        ),
        "fix_example": (
            ".gform_button {\n"
            "    background-color: #c62828;\n"
            "    color: #ffffff;\n"
            "}"
        ),
    },

    "image-alt": {
        "problem": "An image is missing alternative text.",
        "why_it_matters": (
            "Screen-reader users may not understand the meaning "
            "of an informative image."
        ),
        "recommendation": (
            "Add meaningful alt text to informative images. "
            "Use an empty alt attribute for decorative images."
        ),
        "fix_example": (
            '<img src="image.jpg" '
            'alt="Description of the image">'
        ),
    },

    "button-name": {
        "problem": "A button does not have an accessible name.",
        "why_it_matters": (
            "Screen-reader users may not know the purpose of "
            "the button."
        ),
        "recommendation": (
            "Add descriptive visible text or an appropriate "
            "aria-label to the button."
        ),
        "fix_example": (
            '<button aria-label="Submit form">\n'
            '    Submit\n'
            '</button>'
        ),
    },

    "link-name": {
        "problem": "A link does not have an accessible name.",
        "why_it_matters": (
            "Users may not understand the destination or purpose "
            "of the link."
        ),
        "recommendation": (
            "Give the link meaningful visible text or an "
            "accessible name."
        ),
        "fix_example": (
            '<a href="/about">About us</a>'
        ),
    },

    "html-has-lang": {
        "problem": "The HTML element does not specify the page language.",
        "why_it_matters": (
            "Screen readers may pronounce the page content "
            "incorrectly."
        ),
        "recommendation": (
            "Add the correct language attribute to the HTML element."
        ),
        "fix_example": '<html lang="en">',
    },

    "landmark-one-main": {
        "problem": "The page does not have a main landmark.",
        "why_it_matters": (
            "Screen-reader users may find it harder to locate "
            "the main page content."
        ),
        "recommendation": (
            "Wrap the primary page content inside a main element."
        ),
        "fix_example": (
            "<main>\n"
            "    <!-- Main page content -->\n"
            "</main>"
        ),
    },

    "heading-order": {
        "problem": "Heading levels may not follow a logical order.",
        "why_it_matters": (
            "Users navigating through headings may find the "
            "page structure confusing."
        ),
        "recommendation": (
            "Organize headings in a logical hierarchy. Avoid "
            "skipping heading levels without a good reason."
        ),
        "fix_example": (
            "<h1>Main heading</h1>\n"
            "<h2>Section heading</h2>\n"
            "<h3>Subsection heading</h3>"
        ),
    },

    "duplicate-id": {
        "problem": "Multiple elements use the same HTML ID.",
        "why_it_matters": (
            "Labels, scripts, and navigation may refer to the "
            "wrong element."
        ),
        "recommendation": (
            "Give every element a unique ID within the page."
        ),
        "fix_example": (
            '<input id="email" type="email">\n'
            '<input id="phone" type="tel">'
        ),
    },

    "label": {
        "problem": "A form field does not have a proper accessible label.",
        "why_it_matters": (
            "Users may not understand what information they "
            "need to enter."
        ),
        "recommendation": (
            "Add a visible label associated with the form field."
        ),
        "fix_example": (
            '<label for="email">Email address</label>\n'
            '<input id="email" type="email">'
        ),
    },
}


# ---------------------------------------------------------
# ADD RECOMMENDATIONS TO AXE RESULTS
# ---------------------------------------------------------

def add_recommendations(response):
    """
    Add explanations and suggested fixes to axe-core violations.
    """

    for violation in response.get("violations", []):

        rule_id = violation.get("id", "")

        details = RECOMMENDATIONS.get(rule_id)

        if details:
            violation.update(details)

        else:
            violation.update({
                "problem": violation.get(
                    "description",
                    "An accessibility issue was detected."
                ),
                "why_it_matters": (
                    "This issue may make the website harder to use "
                    "for people with disabilities."
                ),
                "recommendation": (
                    "Review the affected HTML element and follow "
                    "the axe-core guidance to correct the issue."
                ),
                "fix_example": None,
            })

    return response


# ---------------------------------------------------------
# DETECT SECURITY-BLOCKED PAGES
# ---------------------------------------------------------

def is_access_blocked(page):
    """
    Detect security-block pages instead of analysing them
    as the actual website.
    """

    blocked_phrases = [
        "web page blocked",
        "access denied",
        "you don't have permission",
        "you do not have permission",
        "request rejected",
        "forbidden",
        "access to this page has been denied",
        "please contact the administrator",
        "attack id:",
        "message id:",
    ]

    try:
        page_title = page.title().strip().lower()

        page_text = page.locator("body").inner_text(
            timeout=10000
        ).strip().lower()

        combined_text = page_title + "\n" + page_text

        strong_block_markers = [
            "web page blocked",
            "attack id:",
            "message id:",
        ]

        if any(
            marker in combined_text
            for marker in strong_block_markers
        ):
            return True

        if any(
            phrase in combined_text
            for phrase in blocked_phrases
        ):
            return True

        return False

    except Exception:
        return False


# ---------------------------------------------------------
# RUN ACCESSIBILITY SCAN
# ---------------------------------------------------------

def run_axe_scan(url):
    """
    Run automated accessibility testing using
    Playwright and axe-core.
    """

    browser = None

    try:
        with sync_playwright() as p:

            browser = p.chromium.launch(headless=True)

            page = browser.new_page()

            page.goto(
                url,
                wait_until="domcontentloaded",
                timeout=30000
            )

            # Allow dynamic page content to load.
            try:
                page.wait_for_load_state(
                    "networkidle",
                    timeout=5000
                )
            except PlaywrightTimeoutError:
                pass

            # Do not analyse a security-block page.
            if is_access_blocked(page):
                return {
                    "scan_success": False,
                    "access_blocked": True,
                    "error": (
                        "The website returned a security-block page "
                        "instead of its actual content. Accessibility "
                        "findings cannot be trusted."
                    ),
                    "violations": [],
                    "passes": [],
                    "incomplete": [],
                }

            # Run axe-core.
            axe = Axe()
            result = axe.run(page)

            response = result.response

            # Add recommendations to the detected violations.
            response = add_recommendations(response)

            response["scan_success"] = True
            response["access_blocked"] = False

            return response

    except Exception as e:

        return {
            "scan_success": False,
            "access_blocked": False,
            "error": str(e),
            "violations": [],
            "passes": [],
            "incomplete": [],
        }

    finally:
        if browser is not None:
            try:
                browser.close()
            except Exception:
                pass


def run_axe_scan_html(html):
    """
    Run axe-core accessibility testing on corrected HTML.
    """
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)

            try:
                page = browser.new_page()

                page.set_content(
                    html,
                    wait_until="domcontentloaded"
                )

                axe = Axe()
                result = axe.run(page)

                response = result.response
                response = add_recommendations(response)

                response["scan_success"] = True
                response["access_blocked"] = False

                return response

            finally:
                browser.close()

    except Exception as e:
        return {
            "scan_success": False,
            "access_blocked": False,
            "error": str(e),
            "violations": [],
            "passes": [],
            "incomplete": []
        }



    
