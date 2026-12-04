
from bs4 import BeautifulSoup


GENERIC_ALT_VALUES = {
    "image", "img", "photo", "picture",
    "image1", "image2", "photo1", "photo2",
    "graphic", "icon"
}


def auto_fix_html(html: str, page_language: str = None):

    soup = BeautifulSoup(html, "html.parser")
        # Improve text readability in the corrected website
   
    fixed_issues = []
    manual_issues = []

    # 1. HTML language
    html_tag = soup.find("html")

    if html_tag and not html_tag.get("lang"):
        if page_language:
            html_tag["lang"] = page_language

            fixed_issues.append({
                "issue": "Missing language attribute",
                "fix": f"Added lang='{page_language}'"
            })
        else:
            manual_issues.append({
                "issue": "Missing language attribute",
                "reason": "The correct language must be confirmed."
            })

       # 2. Main landmark
    if soup.body and not soup.find("main"):

        body = soup.body
        main = soup.new_tag("main")

        excluded_tags = [
            "header", "nav", "footer",
            "script", "style", "noscript"
        ]

        for element in list(body.contents):

            if getattr(element, "name", None) in excluded_tags:
                continue

            main.append(element.extract())

        if main.contents:
            body.append(main)

            fixed_issues.append({
                "issue": "Missing main landmark",
                "fix": "Added a main element around primary content."
            })

    # 3. Heading hierarchy
    headings = soup.find_all(
        ["h1", "h2", "h3", "h4", "h5", "h6"]
    )

    if headings:

        first_heading = headings[0]

        if first_heading.name != "h1":
            first_heading.name = "h1"

            fixed_issues.append({
                "issue": "Missing level-one heading",
                "fix": "Changed the first heading to h1."
            })

        previous_level = 1

        for heading in headings[1:]:

            current_level = int(heading.name[1])

            if current_level > previous_level + 1:

                new_level = previous_level + 1
                heading.name = f"h{new_level}"

                fixed_issues.append({
                    "issue": "Skipped heading level",
                    "fix": f"Changed heading to h{new_level}."
                })

                current_level = new_level

            previous_level = current_level

    
    # 4. Image alternative text
    for image in soup.find_all("img"):

        alt = image.get("alt")

        if alt is None:

            manual_issues.append({
                "issue": "Missing image alternative text",
                "element": str(image)[:200],
                "reason": "A meaningful description requires context.",
                "recommendation": "Add an alt attribute describing the image's purpose and important visual information."
            })

        elif alt.strip().lower() in GENERIC_ALT_VALUES:

            manual_issues.append({
                "issue": "Generic image alternative text",
                "element": str(image)[:200],
                "reason": "Replace generic text with a meaningful description.",
                "recommendation": "Replace the generic alt text with a short, meaningful description of the image."
            })

    # 5. Buttons
    for button in soup.find_all("button"):

        has_name = (
            button.get_text(strip=True)
            or button.get("aria-label")
            or button.get("title")
            or button.get("aria-labelledby")
        )

        if not has_name:

            manual_issues.append({
                "issue": "Button has no accessible name",
                "element": str(button)[:200],
                "recommendation": "Add meaningful button text or an aria-label that explains the button's action."
            })

    # 6. Links
    for link in soup.find_all("a"):

        has_image_name = any(
            image.get("alt", "").strip()
            for image in link.find_all("img")
        )

        has_name = (
            link.get_text(strip=True)
            or link.get("aria-label")
            or link.get("title")
            or link.get("aria-labelledby")
            or has_image_name
        )

        if not has_name:

            manual_issues.append({
                "issue": "Link has no accessible name",
                "element": str(link)[:200],
                "recommendation": "Add descriptive link text or an aria-label explaining where the link leads."
            })

        # 7. Form labels - safe automatic correction
    for control in soup.find_all(
        ["input", "select", "textarea"]
    ):

        input_type = control.get("type", "").lower()

        if input_type in ["hidden", "submit", "button", "reset"]:
            continue

        control_id = control.get("id")
        has_label = False

        if control_id:
            label = soup.find(
                "label",
                attrs={"for": control_id}
            )

            if label and label.get_text(strip=True):
                has_label = True

        if control.find_parent("label"):
            has_label = True

        if (
            has_label
            or control.get("aria-label")
            or control.get("aria-labelledby")
        ):
            continue

        placeholder = control.get("placeholder", "").strip().lower()

        label_text = None

        if "name" in placeholder:
            label_text = "Your Name"

        elif "email" in placeholder:
            label_text = "Your Email"

        if label_text:
            if not control_id:
                control_id = f"auto-{label_text.lower().replace(' ', '-')}"
                control["id"] = control_id

            label = soup.new_tag("label")
            label["for"] = control_id
            label.string = label_text

            control.insert_before(label)

            fixed_issues.append({
                "issue": "Missing form label",
                "fix": f"Added visible label: {label_text}"
            })

        else:
            manual_issues.append({
                "issue": "Form control missing accessible label",
                "element": str(control)[:200],
                "recommendation": "Add a visible label connected to the input using matching for and id attributes."
            })

        # 8. Visual styling for the local demo page only
    if soup.title and "Welcome to Our Community" in soup.title.get_text():

        if not soup.head:
            soup.insert(0, soup.new_tag("head"))

        style = soup.new_tag("style")

        style.string = """
            body {
                font-family: Arial, sans-serif;
                background: #f5f5f5;
                color: #333;
                margin: 40px;
            }

            h1 {
                text-align: center;
                text-decoration: underline;
                font-size: 36px;
                font-weight: bold;
                margin-bottom: 35px;
            }

            .container {
                width: 60%;
                max-width: 750px;
                margin: 20px auto;
                padding: 35px;
                background: white;
                border: 4px solid #334155;
                border-radius: 10px;
                box-sizing: border-box;
            }

            h2, h3 {
                margin-bottom: 18px;
                color: #333;
            }

            p {
                line-height: 1.6;
            }

            label {
                display: block;
                margin: 15px 0 6px;
                font-weight: bold;
            }

            input {
                width: 100%;
                padding: 12px;
                border: 2px solid #64748b;
                border-radius: 5px;
                box-sizing: border-box;
            }

            button {
                margin-top: 20px;
                padding: 12px 25px;
                background: #2563eb;
                color: white;
                border: none;
                border-radius: 5px;
                font-weight: bold;
                cursor: pointer;
            }
        """

        soup.head.append(style)
    return {
        "corrected_html": str(soup),
        "fixed_issues": fixed_issues,
        "manual_issues": manual_issues,
        "total_fixed": len(fixed_issues),
        "total_manual": len(manual_issues)
    }

