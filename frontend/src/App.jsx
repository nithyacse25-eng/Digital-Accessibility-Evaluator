
import { useState, useEffect, useCallback } from "react";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid
} from "recharts";

const API_URL = "http://127.0.0.1:8000";

const SEVERITIES = ["critical", "serious", "moderate", "minor"];

// ---------------------------------------------------------
// BUILT-IN ACCESSIBILITY GUIDANCE
// ---------------------------------------------------------

const GUIDANCE = {
  "aria-dialog-name": {
    problem: "The dialog does not have an accessible name.",
    impact: "Screen-reader users may not understand the purpose of the popup.",
    fix: "Add an aria-label or aria-labelledby attribute to the dialog.",
    example: '<div role="dialog"\n     aria-label="Newsletter subscription">\n</div>',
  },

  "color-contrast": {
    problem: "Text does not have sufficient contrast against its background.",
    impact: "People with low vision or color-vision deficiencies may struggle to read the text.",
    fix: "Change the foreground or background color to achieve at least a 4.5:1 contrast ratio for normal-sized text.",
    example: ".gform_button {\n    background-color: #c62828;\n    color: #ffffff;\n}",
  },

  "html-has-lang": {
    problem: "The HTML element does not specify the page language.",
    impact: "Screen readers may pronounce the content incorrectly.",
    fix: "Add a language attribute to the HTML element.",
    example: '<html lang="en">',
  },

  "image-alt": {
    problem: "An image is missing alternative text.",
    impact: "Screen-reader users may not understand the image.",
    fix: "Add meaningful alt text. Use an empty alt attribute for decorative images.",
    example: '<img src="image.jpg" alt="Description of the image">',
  },

  label: {
    problem: "A form field does not have a proper accessible label.",
    impact: "Users may not understand what information they need to enter.",
    fix: "Add a visible label associated with the form field.",
    example: '<label for="email">Email address</label>\n<input id="email" type="email">',
  },

  "landmark-one-main": {
    problem: "The page does not have a main landmark.",
    impact: "Screen-reader users may find it harder to locate the main content.",
    fix: "Wrap the primary page content in a main element.",
    example: "<main>\n    <!-- Main page content -->\n</main>",
  },

  "meta-viewport": {
    problem: "The viewport configuration may prevent users from zooming.",
    impact: "Users with low vision may be unable to enlarge page content.",
    fix: "Avoid disabling zoom. Use a responsive viewport configuration.",
    example: '<meta name="viewport" content="width=device-width, initial-scale=1">',
  },

  "page-has-heading-one": {
    problem: "The page may not have a level-one heading.",
    impact: "A main heading helps users understand the page's purpose.",
    fix: "Add a meaningful h1 describing the page.",
    example: "<h1>Welcome to our website</h1>",
  },

  region: {
    problem: "Some content may be outside landmark regions.",
    impact: "Screen-reader users may have difficulty navigating the page.",
    fix: "Use landmarks such as header, nav, main, and footer.",
    example: "<header>...</header>\n<nav>...</nav>\n<main>...</main>\n<footer>...</footer>",
  },

  "heading-order": {
    problem: "Heading levels may not follow a logical order.",
    impact: "Users navigating by headings may find the structure confusing.",
    fix: "Organize headings hierarchically using h1, h2, h3, and so on.",
    example: "<h1>Main heading</h1>\n<h2>Section heading</h2>\n<h3>Subsection</h3>",
  },

  "button-name": {
    problem: "A button does not have an accessible name.",
    impact: "Screen readers may not communicate what the button does.",
    fix: "Add descriptive text or an accessible aria-label.",
    example: '<button aria-label="Submit form">Submit</button>',
  },

  "link-name": {
    problem: "A link does not have an accessible name.",
    impact: "Users may not understand the link's destination.",
    fix: "Give the link meaningful visible text or an accessible name.",
    example: '<a href="/about">About us</a>',
  },

  "duplicate-id": {
    problem: "Multiple elements use the same HTML ID.",
    impact: "Labels and page navigation may not work correctly.",
    fix: "Make every ID unique within the page.",
    example: '<input id="email">\n<input id="phone">',
  },
};


// ---------------------------------------------------------
// HELPER FUNCTIONS
// ---------------------------------------------------------

function getGuidance(ruleId, description) {
  return (
    GUIDANCE[ruleId] || {
      problem:
        description ||
        "The automated checker detected a possible accessibility issue.",
      impact:
        "This may make the website harder to use for people with disabilities.",
      fix:
        "Review the affected element and follow the axe-core guidance to correct the issue.",
      example: null,
    }
  );
}


function getWcagLabels(tags = []) {
  if (!Array.isArray(tags)) return "Not specified";

  const labels = tags
    .filter((tag) => /^wcag\d/i.test(tag))
    .map((tag) => {
      const match = tag.match(/^wcag(\d)(\d)(\d{1,2})$/i);

      return match
        ? `WCAG ${match[1]}.${match[2]}.${match[3]}`
        : null;
    })
    .filter(Boolean);

  if (labels.length) {
    return [...new Set(labels)].join(", ");
  }

  if (tags.includes("best-practice")) {
    return "Best practice";
  }

  return "Not specified";
}


function getScoreColor(score) {
  if (score === null || score === undefined) {
    return "text-slate-400";
  }

  if (score >= 90) return "text-green-400";
  if (score >= 75) return "text-blue-400";
  if (score >= 50) return "text-yellow-400";

  return "text-red-400";
}


function getStatus(score) {
  if (score === null || score === undefined) {
    return "Unavailable";
  }

  if (score >= 90) return "Good";
  if (score >= 75) return "Needs Improvement";
  if (score >= 50) return "Poor";

  return "Critical";
}


// Get unique accessibility rules from a scan
function getComparableIssues(data) {
  if (!data) return [];

  const axeSucceeded =
    data.axe_scan?.scan_success === true &&
    Array.isArray(data.axe_scan?.violations);

  const issues = axeSucceeded
    ? data.axe_scan.violations
    : Array.isArray(data.issues)
      ? data.issues
      : [];

  const unique = new Map();

  issues.forEach((issue) => {
    const id = String(
      issue.id ||
      issue.rule_id ||
      issue.type ||
      issue.help ||
      "unknown"
    );

    if (!unique.has(id)) {
      unique.set(id, {
        id,
        name: issue.help || issue.type || issue.id || id,
        severity: issue.impact || issue.severity || "unknown",
      });
    }
  });

  return Array.from(unique.values());
}


// ---------------------------------------------------------
// REUSABLE UI COMPONENTS
// ---------------------------------------------------------

function SectionCard({ children, className = "" }) {
  return (
    <section
      className={`rounded-2xl border border-slate-700 bg-[#0f172a] p-6 md:p-7 ${className}`}
    >
      {children}
    </section>
  );
}


function SeverityCard({ severity, count }) {
  const styles = {
    critical: "border-red-900 text-red-300",
    serious: "border-orange-900 text-orange-300",
    moderate: "border-yellow-900 text-yellow-300",
    minor: "border-green-900 text-green-300",
  };

  return (
    <div
      className={`rounded-xl border bg-[#0f172a] p-6 ${styles[severity]}`}
    >
      <p className="capitalize text-slate-400">
        {severity} Rules
      </p>

      <p className="mt-2 text-4xl font-bold">
        {count}
      </p>
    </div>
  );
}


// ---------------------------------------------------------
// GUIDANCE COMPONENT
// ---------------------------------------------------------

function Guidance({ issue }) {
  const guidance = getGuidance(
    issue.id,
    issue.description
  );

  const problem =
    issue.problem || guidance.problem;

  const impact =
    issue.why_it_matters ||
    issue.impact ||
    guidance.impact;

  const fix =
    issue.recommendation ||
    guidance.fix;

  const example =
    issue.fix_example ||
    guidance.example;

  const copyCode = async () => {
    const textToCopy = example || fix;

    try {
      await navigator.clipboard.writeText(textToCopy);
      alert("Recommendation copied successfully!");
    } catch {
      alert(
        "Unable to copy automatically. Please select and copy the text manually."
      );
    }
  };

  return (
    <div className="mt-5 space-y-4">

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">

        <div className="rounded-lg bg-slate-800/60 p-4">
          <h5 className="mb-2 font-semibold text-blue-300">
            What is the problem?
          </h5>

          <p className="text-sm text-slate-300">
            {problem}
          </p>
        </div>

        <div className="rounded-lg bg-slate-800/60 p-4">
          <h5 className="mb-2 font-semibold text-yellow-300">
            Why does it matter?
          </h5>

          <p className="text-sm text-slate-300">
            {impact}
          </p>
        </div>

        <div className="rounded-lg bg-slate-800/60 p-4">
          <h5 className="mb-2 font-semibold text-green-300">
            Recommended Solution
          </h5>

          <p className="text-sm text-slate-300">
            {fix}
          </p>
        </div>

      </div>

      {example && (
        <div className="rounded-xl border border-slate-700 bg-black/30 p-5">

          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">

            <h5 className="font-semibold text-green-300">
              Suggested Code Correction
            </h5>

            <button
              onClick={copyCode}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold hover:bg-blue-500"
            >
              Copy Code
            </button>

          </div>

          <pre className="overflow-x-auto whitespace-pre-wrap break-words rounded-lg bg-[#020617] p-4 text-sm text-green-300">
            <code>{example}</code>
          </pre>

          <p className="mt-3 text-xs text-slate-400">
            This is an example correction. Developers should
            verify the code against the actual website structure
            before applying it.
          </p>

        </div>
      )}
    </div>
  );
}


// ---------------------------------------------------------
// ISSUE CARD
// ---------------------------------------------------------

function IssueCard({ issue, index }) {
  const severity = String(
    issue.severity || "unknown"
  ).toLowerCase();

  const severityStyle = {
    critical: "bg-red-900/50 text-red-300",
    serious: "bg-orange-900/50 text-orange-300",
    moderate: "bg-yellow-900/50 text-yellow-300",
    minor: "bg-green-900/50 text-green-300",
  };

  return (
    <article className="rounded-xl border border-slate-700 bg-[#0f172a] p-6">

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">

        <div>
          <h3 className="text-xl font-semibold">
            {issue.title}
          </h3>

          <p className="mt-1 text-sm text-blue-400">
            Rule: {issue.id}
          </p>
        </div>

        <span
          className={`w-fit rounded-full px-3 py-1 text-sm font-semibold ${
            severityStyle[severity] ||
            "bg-slate-800 text-slate-300"
          }`}
        >
          {severity}
        </span>

      </div>

      {issue.description && (
        <p className="mt-4 text-slate-300">
          {issue.description}
        </p>
      )}

      <p className="mt-4 text-sm text-slate-400">
        WCAG / Rule Tags:{" "}
        <span className="font-semibold text-blue-300">
          {getWcagLabels(issue.tags)}
        </span>
      </p>

      <Guidance issue={issue} />

      {issue.nodes?.length > 0 && (
        <div className="mt-5">

          <p className="mb-2 text-sm text-slate-400">
            Affected Elements:{" "}
            <span className="font-semibold text-white">
              {issue.nodes.length}
            </span>
          </p>

          {issue.nodes.slice(0, 3).map((node, nodeIndex) => (
            <div
              key={nodeIndex}
              className="mt-2 rounded-lg bg-black/30 p-3"
            >

              <code className="break-all text-sm text-slate-300">
                {node.html || node.target?.join(", ")}
              </code>

              {node.failureSummary && (
                <p className="mt-2 whitespace-pre-line text-sm text-slate-400">
                  {node.failureSummary}
                </p>
              )}

            </div>
          ))}

          {issue.nodes.length > 3 && (
            <p className="mt-2 text-sm text-slate-500">
              + {issue.nodes.length - 3} more affected elements
            </p>
          )}

        </div>
      )}

      {issue.helpUrl && (
        <a
          href={issue.helpUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-block text-blue-400 hover:underline"
        >
          View axe-core guidance →
        </a>
      )}

    </article>
  );
}


/* =========================================================
   ACCESSIBILITY CHARTS
========================================================= */

function AccessibilityCharts({
  issues = [],
  severityCounts = {},
  history = []
}) {
  const colors = {
    Critical: "#ef4444",
    Serious: "#f97316",
    Moderate: "#eab308",
    Minor: "#22c55e"
  };

  // PIE CHART DATA
  const severityData = [
    {
      name: "Critical",
      value: Number(severityCounts.critical || 0)
    },
    {
      name: "Serious",
      value: Number(severityCounts.serious || 0)
    },
    {
      name: "Moderate",
      value: Number(severityCounts.moderate || 0)
    },
    {
      name: "Minor",
      value: Number(severityCounts.minor || 0)
    }
  ].filter(item => item.value > 0);

  // WEBSITE SCORE DATA
  const scoreData = history.slice(0, 8).map((item, index) => {
    let name = item.url || `Website ${index + 1}`;

    try {
      name = new URL(name).hostname.replace("www.", "");
    } catch {
      // Keep original name
    }

    return {
      website: name,
      score: Number(
        item.score ?? item.accessibility_score ?? 0
      )
    };
  }).reverse();

  // COMMON ACCESSIBILITY ISSUES
  const issueMap = {};

  issues.forEach(issue => {
    const name = issue.id || issue.title || "Other";

    const count = Array.isArray(issue.nodes)
      ? Math.max(issue.nodes.length, 1)
      : 1;

    issueMap[name] = (issueMap[name] || 0) + count;
  });

  const commonIssues = Object.entries(issueMap)
    .map(([name, count]) => ({
      name: name.length > 25
        ? name.substring(0, 25) + "..."
        : name,
      count
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const tooltipStyle = {
    backgroundColor: "#0f172a",
    border: "1px solid #475569",
    borderRadius: "8px",
    color: "#ffffff"
  };

  return (
    <section className="mb-8">

      <div className="mb-6">
        <h2 className="text-2xl font-bold">
          Accessibility Analytics
        </h2>

        <p className="mt-2 text-slate-400">
          Visual analysis of website accessibility results.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">

        {/* PIE CHART */}

        <div className="rounded-2xl border border-slate-700 bg-[#0f172a] p-6">

          <h3 className="mb-2 text-lg font-bold">
            Issue Severity Distribution
          </h3>

          <p className="mb-4 text-sm text-slate-400">
            Distribution of issues by severity.
          </p>

          {severityData.length > 0 ? (

            <ResponsiveContainer width="100%" height={280}>
              <PieChart>

                <Pie
                  data={severityData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={95}
                  paddingAngle={4}
                  label={({ name, value }) =>
                    `${name}: ${value}`
                  }
                >
                  {severityData.map((entry, index) => (
                    <Cell
                      key={index}
                      fill={colors[entry.name]}
                    />
                  ))}
                </Pie>

                <Tooltip contentStyle={tooltipStyle} />
                <Legend />

              </PieChart>
            </ResponsiveContainer>

          ) : (

            <div className="flex h-[280px] items-center justify-center text-slate-400">
              No severity data available.
            </div>

          )}

        </div>


        {/* WEBSITE SCORE CHART */}

        <div className="rounded-2xl border border-slate-700 bg-[#0f172a] p-6">

          <h3 className="mb-2 text-lg font-bold">
            Website Accessibility Scores
          </h3>

          <p className="mb-4 text-sm text-slate-400">
            Scores from saved website scans.
          </p>

          {scoreData.length > 0 ? (

            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={scoreData}>

                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#334155"
                />

                <XAxis
                  dataKey="website"
                  stroke="#94a3b8"
                  tick={{ fontSize: 11 }}
                />

                <YAxis
                  domain={[0, 100]}
                  stroke="#94a3b8"
                />

                <Tooltip contentStyle={tooltipStyle} />

                <Bar
                  dataKey="score"
                  name="Accessibility Score"
                  fill="#38bdf8"
                  radius={[6, 6, 0, 0]}
                />

              </BarChart>
            </ResponsiveContainer>

          ) : (

            <div className="flex h-[280px] items-center justify-center text-slate-400">
              Scan websites to view score history.
            </div>

          )}

        </div>


        {/* COMMON ISSUES CHART */}

        <div className="rounded-2xl border border-slate-700 bg-[#0f172a] p-6 lg:col-span-2">

          <h3 className="mb-2 text-lg font-bold">
            Most Common Accessibility Issues
          </h3>

          <p className="mb-4 text-sm text-slate-400">
            Number of affected elements for each detected rule.
          </p>

          {commonIssues.length > 0 ? (

            <ResponsiveContainer width="100%" height={300}>
              <BarChart
                data={commonIssues}
                layout="vertical"
                margin={{
                  top: 5,
                  right: 25,
                  left: 20,
                  bottom: 5
                }}
              >

                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#334155"
                />

                <XAxis
                  type="number"
                  stroke="#94a3b8"
                />

                <YAxis
                  type="category"
                  dataKey="name"
                  width={150}
                  stroke="#94a3b8"
                  tick={{ fontSize: 11 }}
                />

                <Tooltip contentStyle={tooltipStyle} />

                <Bar
                  dataKey="count"
                  name="Affected Elements"
                  fill="#a78bfa"
                  radius={[0, 6, 6, 0]}
                />

              </BarChart>
            </ResponsiveContainer>

          ) : (

            <div className="flex h-[280px] items-center justify-center text-slate-400">
              No accessibility issues available.
            </div>

          )}

        </div>

      </div>

    </section>
  );
}

// ---------------------------------------------------------
// MAIN APPLICATION
// ---------------------------------------------------------

function App() {

  const [currentPage, setCurrentPage] = useState("dashboard");

  const [url, setUrl] = useState("");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [deletingId, setDeletingId] = useState(null);
  const [clearingHistory, setClearingHistory] = useState(false);

  const [previousId, setPreviousId] = useState("");
  const [latestId, setLatestId] = useState("");
  const [comparison, setComparison] = useState(null);
  const [comparisonError, setComparisonError] = useState("");
  const [comparisonLoading, setComparisonLoading] = useState(false);

  const [pdfLoading, setPdfLoading] = useState(false);
  const [autoFixLoading, setAutoFixLoading] = useState(false);
  const [autoFixResult, setAutoFixResult] = useState(null);
  const [zoomedScreenshot, setZoomedScreenshot] = useState(null);
  const [autoFixError, setAutoFixError] = useState("");


  // -------------------------------------------------------
  // LOAD SCAN HISTORY
  // -------------------------------------------------------

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError("");

    try {
      const response = await fetch(`${API_URL}/history`);

      if (!response.ok) {
        throw new Error("Unable to load scan history.");
      }

      const data = await response.json();

      setHistory(Array.isArray(data) ? data : []);

    } catch (err) {
      setHistoryError(err.message);

    } finally {
      setHistoryLoading(false);
    }
  }, []);


  useEffect(() => {
    loadHistory();
  }, [loadHistory]);


  // -------------------------------------------------------
  // SCAN WEBSITE
  // -------------------------------------------------------

  const scanWebsite = async () => {

    if (!url.trim()) {
      setError("Please enter a website URL.");
      return;
    }

    let finalUrl = url.trim();

    if (!/^https?:\/\//i.test(finalUrl)) {
      finalUrl = `https://${finalUrl}`;
    }

    try {
      const parsed = new URL(finalUrl);

      if (!["http:", "https:"].includes(parsed.protocol)) {
        throw new Error(
          "Only HTTP and HTTPS URLs are supported."
        );
      }

      finalUrl = parsed.href;

    } catch (err) {
      setError(err.message || "Please enter a valid URL.");
      return;
    }

    setLoading(true);
    setError("");
    setResult(null);

    try {
      const response = await fetch(`${API_URL}/scan`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ url: finalUrl }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          data.detail ||
          data.error ||
          "Website scanning failed."
        );
      }

      setResult(data);
      setUrl(finalUrl);

      await loadHistory();

    } catch (err) {
      setError(
        err.message || "Could not connect to the backend."
      );

    } finally {
      setLoading(false);
    }
  };
  // -------------------------------------------------------
// AUTOMATICALLY FIX WEBSITE
// -------------------------------------------------------

const autoFixWebsite = async () => {

  const targetUrl = result?.url || url;

  if (!targetUrl) {
    setAutoFixError("Please scan a website first.");
    return;
  }

  setAutoFixLoading(true);
  setAutoFixError("");
  setAutoFixResult(null);

  try {
    const response = await fetch(`${API_URL}/auto-fix`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ url: targetUrl }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.detail || "Automatic correction failed."
      );
    }

    setAutoFixResult(data);

  } catch (err) {
    setAutoFixError(err.message);

  } finally {
    setAutoFixLoading(false);
  }
};

const downloadAutoFixPDF = async () => {
  try {
    const response = await fetch(`${API_URL}/auto-fix-report`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        ...autoFixResult,
        original_score: score,
        original_severity_counts: severityCounts,
      }),
    });

    if (!response.ok) {
      throw new Error("Could not generate PDF report.");
    }

    const blob = await response.blob();
    const downloadUrl = window.URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = downloadUrl;
    link.download = "accessibility_auto_fix_report.pdf";
    link.click();

    window.URL.revokeObjectURL(downloadUrl);
  } catch (error) {
    console.error(error);
    alert(error.message);
  }
};
  const downloadFixedHtml = () => {
  if (!autoFixResult?.corrected_html) return;

  const blob = new Blob(
    [autoFixResult.corrected_html],
    { type: "text/html" }
  );

  const objectUrl = window.URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = objectUrl;
  link.download = "accessibility-improved.html";

  document.body.appendChild(link);
  link.click();
  link.remove();

  window.URL.revokeObjectURL(objectUrl);
};

  // -------------------------------------------------------
  // OPEN A SAVED SCAN
  // -------------------------------------------------------

  const viewScan = async (id) => {
    setError("");

    try {
      const response = await fetch(
        `${API_URL}/history/${id}`
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || "Unable to load scan."
        );
      }

      if (!data.result) {
        throw new Error(
          "Saved scan results are unavailable."
        );
      }

      setResult(data.result);
      setUrl(data.url || data.result.url || "");
      setCurrentPage("dashboard");

      window.scrollTo({
        top: 0,
        behavior: "smooth",
      });

    } catch (err) {
      setHistoryError(err.message);
    }
  };


  // -------------------------------------------------------
  // COMPARE TWO DIFFERENT WEBSITES
  // -------------------------------------------------------

  const compareScans = async () => {

    if (!previousId || !latestId) {
      setComparisonError("Please select both websites.");
      return;
    }

    if (previousId === latestId) {
      setComparisonError(
        "Please select two different scans."
      );
      return;
    }

    const firstItem = history.find(
      (item) => String(item.id) === String(previousId)
    );

    const secondItem = history.find(
      (item) => String(item.id) === String(latestId)
    );

    if (!firstItem || !secondItem) {
      setComparisonError(
        "Selected scan was not found."
      );
      return;
    }

    setComparisonLoading(true);
    setComparisonError("");
    setComparison(null);

    try {
      const [response1, response2] = await Promise.all([
        fetch(`${API_URL}/history/${firstItem.id}`),
        fetch(`${API_URL}/history/${secondItem.id}`),
      ]);

      const data1 = await response1.json();
      const data2 = await response2.json();

      if (!response1.ok || !response2.ok) {
        throw new Error(
          "Unable to retrieve saved scans."
        );
      }

      const firstResult = data1.result;
      const secondResult = data2.result;

      if (!firstResult || !secondResult) {
        throw new Error(
          "Complete scan results are unavailable."
        );
      }

      const firstIssues =
        getComparableIssues(firstResult);

      const secondIssues =
        getComparableIssues(secondResult);

      const firstMap = new Map(
        firstIssues.map((issue) => [issue.id, issue])
      );

      const secondMap = new Map(
        secondIssues.map((issue) => [issue.id, issue])
      );

      // Rules found only on the first website
      const firstOnly = firstIssues.filter(
        (issue) => !secondMap.has(issue.id)
      );

      // Rules found only on the second website
      const secondOnly = secondIssues.filter(
        (issue) => !firstMap.has(issue.id)
      );

      // Rules found on both websites
      const commonRules = firstIssues.filter(
        (issue) => secondMap.has(issue.id)
      );

      const firstScore = Number(
        firstResult.accessibility_score
      );

      const secondScore = Number(
        secondResult.accessibility_score
      );

      const firstValid = Number.isFinite(firstScore);
      const secondValid = Number.isFinite(secondScore);

      setComparison({
        previous: firstItem,
        latest: secondItem,

        oldScore: firstValid ? firstScore : null,
        newScore: secondValid ? secondScore : null,

        difference:
          firstValid && secondValid
            ? secondScore - firstScore
            : null,

        fixed: firstOnly,
        newIssues: secondOnly,
        commonRules,

        oldSeverity:
          firstResult.severity_counts || {},

        newSeverity:
          secondResult.severity_counts || {},
      });

    } catch (err) {
      setComparisonError(err.message);

    } finally {
      setComparisonLoading(false);
    }
  };


  // -------------------------------------------------------
  // DELETE ONE SCAN
  // -------------------------------------------------------

  const deleteScan = async (id) => {

    if (!window.confirm(
      "Delete this scan from history?"
    )) {
      return;
    }

    setDeletingId(id);
    setHistoryError("");

    try {
      const response = await fetch(
        `${API_URL}/history/${id}`,
        {
          method: "DELETE",
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || "Unable to delete scan."
        );
      }

      setHistory((items) =>
        items.filter(
          (item) => String(item.id) !== String(id)
        )
      );

      if (String(id) === previousId) {
        setPreviousId("");
      }

      if (String(id) === latestId) {
        setLatestId("");
      }

      setComparison(null);

    } catch (err) {
      setHistoryError(err.message);

    } finally {
      setDeletingId(null);
    }
  };


  // -------------------------------------------------------
  // CLEAR ALL HISTORY
  // -------------------------------------------------------

  const clearHistory = async () => {

    if (!history.length) return;

    if (!window.confirm(
      "Delete all saved scan history?"
    )) {
      return;
    }

    setClearingHistory(true);
    setHistoryError("");

    try {
      const response = await fetch(
        `${API_URL}/history`,
        {
          method: "DELETE",
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || "Unable to clear history."
        );
      }

      setHistory([]);
      setPreviousId("");
      setLatestId("");
      setComparison(null);

    } catch (err) {
      setHistoryError(err.message);

    } finally {
      setClearingHistory(false);
    }
  };


  // -------------------------------------------------------
  // DOWNLOAD PDF REPORT
  // -------------------------------------------------------

  const downloadPdf = async () => {

    if (!result) return;

    setPdfLoading(true);
    setError("");

    try {
      const response = await fetch(
        `${API_URL}/download-report`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(result),
        }
      );

      if (!response.ok) {
        const data = await response.json().catch(
          () => ({})
        );

        throw new Error(
          data.detail || "PDF generation failed."
        );
      }

      const blob = await response.blob();

      const objectUrl =
        window.URL.createObjectURL(blob);

      const link = document.createElement("a");

      link.href = objectUrl;
      link.download = "accessibility_report.pdf";

      document.body.appendChild(link);

      link.click();
      link.remove();

      window.URL.revokeObjectURL(objectUrl);

    } catch (err) {
      setError(err.message);

    } finally {
      setPdfLoading(false);
    }
  };


  // -------------------------------------------------------
  // PREPARE SCAN RESULTS FOR DISPLAY
  // -------------------------------------------------------

  const scoreValue = result?.accessibility_score;

  const score =
    scoreValue !== null &&
    scoreValue !== undefined &&
    scoreValue !== "" &&
    Number.isFinite(Number(scoreValue))
      ? Math.max(
          0,
          Math.min(100, Number(scoreValue))
        )
      : null;

  const severityCounts = {
    critical: Number(
      result?.severity_counts?.critical ?? 0
    ),

    serious: Number(
      result?.severity_counts?.serious ?? 0
    ),

    moderate: Number(
      result?.severity_counts?.moderate ?? 0
    ),

    minor: Number(
      result?.severity_counts?.minor ?? 0
    ),
  };

  const axeCompleted =
    result?.axe_scan?.scan_success === true;

  const issues = axeCompleted
    ? (result.axe_scan.violations || []).map(
        (issue) => ({
          id: issue.id,
          title: issue.help || issue.id,
          severity: issue.impact || "unknown",
          description: issue.description,
          helpUrl: issue.helpUrl,
          tags: issue.tags || [],
          nodes: issue.nodes || [],

          problem: issue.problem,
          why_it_matters: issue.why_it_matters,
          recommendation: issue.recommendation,
          fix_example: issue.fix_example,
        })
      )
    : (result?.issues || []).map((issue) => ({
        id:
          issue.rule_id ||
          issue.id ||
          issue.type,

        title:
          issue.help ||
          issue.type ||
          issue.rule_id ||
          "Accessibility issue",

        severity: issue.severity || "unknown",
        description: issue.description,
        helpUrl: issue.helpUrl,
        tags: issue.tags || [],
        nodes: issue.nodes || [],
      }));


  // -------------------------------------------------------
  // WCAG SUMMARY
  // -------------------------------------------------------

  const wcagBreakdown = {};

  issues.forEach((issue) => {
    const label = getWcagLabels(issue.tags);

    if (!wcagBreakdown[label]) {
      wcagBreakdown[label] = [];
    }

    wcagBreakdown[label].push(issue.title);
  });


  // -------------------------------------------------------
  // NAVIGATION
  // -------------------------------------------------------

  const navigation = [
    {
      id: "dashboard",
      label: "Dashboard",
      icon: "⌂",
    },
    {
      id: "compare",
      label: "Compare Scans",
      icon: "⇄",
    },
    {
      id: "history",
      label: "Scan History",
      icon: "◷",
    },
    {
      id: "issues",
      label: "Issues & Recommendations",
      icon: "⚑",
    },
  ];


  // -------------------------------------------------------
  // PAGE LAYOUT
  // -------------------------------------------------------

  return (
    <div className="min-h-screen bg-[#020617] text-white">

      {/* HEADER */}

      <header className="border-b border-slate-800 bg-[#0f172a]">

        <div className="mx-auto max-w-7xl px-6 py-5">

          <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">

            <div>
              <h1 className="text-2xl font-bold">
                Accessibility Evaluator
              </h1>

              <p className="mt-1 text-slate-400">
                WCAG-based website accessibility analysis
              </p>
            </div>

          </div>

          <nav
            aria-label="Main navigation"
            className="mt-5 flex flex-wrap gap-3"
          >

            {navigation.map((item) => (
              <button
                key={item.id}
                onClick={() => setCurrentPage(item.id)}
                aria-current={
                  currentPage === item.id
                    ? "page"
                    : undefined
                }
                className={`rounded-lg px-4 py-3 text-sm font-semibold transition ${
                  currentPage === item.id
                    ? "bg-blue-600 text-white"
                    : "border border-slate-700 text-slate-300 hover:bg-slate-800"
                }`}
              >
                <span className="mr-2">
                  {item.icon}
                </span>

                {item.label}
              </button>
            ))}

          </nav>

        </div>
      </header>


      <main className="mx-auto max-w-7xl px-6 py-10">


        {/* =================================================
            DASHBOARD PAGE
        ================================================= */}

        {currentPage === "dashboard" && (
          <>

            <section className="mb-10 text-center">

              <h2 className="mb-4 text-4xl font-bold md:text-5xl">
                Make the Web More Accessible
              </h2>

              <p className="mx-auto max-w-2xl text-slate-400">
                Analyze a website for common accessibility
                problems and receive practical recommendations.
              </p>

            </section>


            {/* WEBSITE INPUT */}

            <SectionCard>

              <label
                htmlFor="website-url"
                className="mb-3 block text-lg font-semibold"
              >
                Website URL
              </label>

              <div className="flex flex-col gap-4 md:flex-row">

                <input
                  id="website-url"
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !loading) {
                      scanWebsite();
                    }
                  }}
                  placeholder="https://example.com"
                  className="flex-1 rounded-lg border border-slate-600 bg-[#020617] px-5 py-4 text-lg outline-none focus:border-blue-500"
                />

                <button
                  onClick={scanWebsite}
                  disabled={loading}
                  className="rounded-lg bg-blue-600 px-8 py-4 text-lg font-semibold hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {loading ? "Scanning..." : "Scan Website"}
                </button>

              </div>

              <p className="mt-4 text-sm text-slate-400">
                Enter a publicly accessible website URL to begin analysis.
              </p>

            </SectionCard>


            {/* ERROR */}

            {error && (
              <div
                role="alert"
                className="mt-6 rounded-xl border border-red-800 bg-red-950/40 p-5 text-red-300"
              >
                {error}
              </div>
            )}


            {/* LOADING */}

            {loading && (
              <div
                className="mt-10 text-center"
                role="status"
              >

                <div className="inline-block h-10 w-10 animate-spin rounded-full border-4 border-slate-600 border-t-blue-500" />

                <p className="mt-4 text-slate-400">
                  Analyzing website accessibility...
                </p>

              </div>
            )}


            {/* SCAN RESULTS */}

            {result && !loading && (
              <section className="mt-12">

                <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">

                  <h2 className="text-3xl font-bold">
                    Scan Results
                  </h2>

                  <div className="flex flex-wrap gap-3">

                    <button
                      onClick={() => setCurrentPage("issues")}
                      className="rounded-lg border border-slate-600 px-5 py-3 font-semibold hover:bg-slate-800"
                    >
                      View Issues
                    </button>
                    <button
                        onClick={autoFixWebsite}
                        disabled={autoFixLoading}
                        className="rounded-lg bg-purple-600 px-5 py-3 font-semibold hover:bg-purple-500 disabled:opacity-50"
                        >
                        {autoFixLoading ? "Fixing..." : "Auto-Fix Website"}
                        </button>
                    
  

                    <button
                      onClick={downloadPdf}
                      disabled={pdfLoading}
                      className="rounded-lg bg-emerald-600 px-6 py-3 font-semibold hover:bg-emerald-500 disabled:opacity-50"
                    >
                      {pdfLoading
                        ? "Generating PDF..."
                        : "Download PDF Report"}
                    </button>

                  </div>

                </div>


                {/* SCORE */}
                {/* ENLARGED SCREENSHOT POPUP */}
{zoomedScreenshot && (
  <div
    className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-6"
    onClick={() => setZoomedScreenshot(null)}
  >
    <button
      onClick={() => setZoomedScreenshot(null)}
      className="absolute right-6 top-4 text-4xl font-bold text-white"
      aria-label="Close enlarged screenshot"
    >
      &times;
    </button>

    <img
      src={zoomedScreenshot}
      alt="Enlarged website screenshot"
      onClick={(event) => event.stopPropagation()}
      className="max-h-[90vh] max-w-[95vw] rounded-lg border-2 border-white object-contain"
    />
  </div>
)}
                {/* AUTO-FIX RESULTS */}

{autoFixError && (
  <div
    role="alert"
    className="mb-6 rounded-xl border border-red-700 bg-red-950/40 p-4 text-red-300"
  >
    {autoFixError}
  </div>
)}

{autoFixResult && (
  <SectionCard className="mb-6">

    <h3 className="text-2xl font-bold">
      Automatic Correction Results
    </h3>

    <div className="mt-4 flex flex-wrap gap-4">
      <p className="text-emerald-400">
        Automatically fixed: {autoFixResult.total_fixed}
      </p>

      <p className="text-amber-400">
        Needs manual attention: {autoFixResult.total_manual}
      </p>
    </div>

    <button
      onClick={downloadFixedHtml}
      className="mt-5 rounded-lg bg-emerald-600 px-5 py-3 font-semibold hover:bg-emerald-500"
    >
      Download Corrected HTML
    </button>
    <button
  onClick={downloadAutoFixPDF}
  className="mt-3 rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700"
>
  Download PDF Report
</button>
        <div className="mt-8">

  <h4 className="mb-3 text-lg font-semibold">
    Corrected Website Preview
  </h4>

  <iframe
    title="Corrected Website Preview"
    srcDoc={autoFixResult.corrected_html}
    sandbox=""
    className="w-full rounded-xl border border-slate-600 bg-white"
    style={{ height: "600px" }}
  />

</div>


{/* BEFORE AND AFTER SCORE COMPARISON */}
<div className="mt-8 rounded-xl border border-blue-500/30 bg-slate-800/50 p-6">

  <h3 className="mb-6 text-xl font-bold">
    Accessibility Score Comparison
  </h3>

  <div className="grid grid-cols-1 gap-5 md:grid-cols-3">

    <div className="rounded-xl bg-slate-900 p-5">
      <p className="text-sm text-slate-400">
        Original Score
      </p>
      <p className="mt-2 text-4xl font-bold text-red-400">
        {score ?? "N/A"} / 100
      </p>
    </div>

    <div className="rounded-xl bg-slate-900 p-5">
      <p className="text-sm text-slate-400">
        Corrected Score
      </p>
      <p className="mt-2 text-4xl font-bold text-green-400">
        {autoFixResult.corrected_score ?? "N/A"} / 100
      </p>
    </div>

    <div className="rounded-xl bg-slate-900 p-5">
      <p className="text-sm text-slate-400">
        Score Improvement
      </p>
      <p className="mt-2 text-4xl font-bold text-blue-400">
        {typeof score === "number" &&
        typeof autoFixResult.corrected_score === "number"
          ? `${autoFixResult.corrected_score - score > 0 ? "+" : ""}${autoFixResult.corrected_score - score}`
          : "N/A"}
      </p>
    </div>

  </div>

  <h4 className="mb-4 mt-8 font-semibold">
    Accessibility Issues by Severity
  </h4>

  <div className="grid grid-cols-2 gap-4 md:grid-cols-4">

    {["critical", "serious", "moderate", "minor"].map((severity) => (
      <div key={severity} className="rounded-lg bg-slate-900 p-4">
        <p className="capitalize text-slate-400">
          {severity}
        </p>

        <p className="mt-2 text-xl font-bold">
          {severityCounts[severity] ?? 0}
          {" → "}
          {autoFixResult.corrected_severity_counts?.[severity] ?? "N/A"}
        </p>
      </div>
    ))}

  </div>

  <p className="mt-5 text-xs text-slate-400">
    Scores are calculated using the same severity-based scoring formula.
    Some accessibility issues may still require manual correction.
  </p>

</div>


{/* CORRECTION SUMMARY */}
<div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">

  {/* AUTOMATICALLY FIXED */}
  <div className="rounded-xl border border-green-500/30 bg-slate-800/50 p-5">

    <h3 className="mb-4 text-xl font-bold text-green-400">
      Automatically Fixed ({autoFixResult.total_fixed})
    </h3>

    {autoFixResult.fixed_issues?.length > 0 ? (
      autoFixResult.fixed_issues.map((item, index) => (
        <div key={index} className="mb-3 rounded-lg bg-slate-900 p-4">
          <p className="font-semibold text-white">
            {item.issue}
          </p>
          <p className="mt-2 text-sm text-slate-300">
            {item.fix}
          </p>
        </div>
      ))
    ) : (
      <p className="text-slate-400">
        No automatic corrections were made.
      </p>
    )}

  </div>

  {/* MANUAL CORRECTIONS */}
  <div className="rounded-xl border border-orange-500/30 bg-slate-800/50 p-5">

    <h3 className="mb-4 text-xl font-bold text-orange-400">
      Needs Manual Attention ({autoFixResult.total_manual})
    </h3>

    
{autoFixResult.manual_issues?.length > 0 ? (
  autoFixResult.manual_issues.map((item, index) => (
    <div key={index} className="mb-3 rounded-lg bg-slate-900 p-4">

      <p className="font-semibold text-white">
        {item.issue}
      </p>

      <p className="mt-2 text-xs text-slate-400">
        Affected element:
      </p>

      <code className="mt-1 block break-all text-xs text-orange-300">
        {item.element}
      </code>

      <p className="mt-3 text-sm font-semibold text-blue-300">
        Recommended Fix:
      </p>

      <p className="mt-1 text-sm text-slate-300">
        {item.recommendation || "Please review this issue manually."}
      </p>

    </div>
  ))
) : (
  <p className="text-slate-400">
    No manual corrections are required.
  </p>
)}

  </div>

</div>


{/* BEFORE AND AFTER SCREENSHOT COMPARISON */}
<div className="mt-10">
  <h4 className="mb-5 text-xl font-bold">
    Before vs After Accessibility Correction
  </h4>

  <div className="grid grid-cols-1 gap-6 md:grid-cols-2">

    {/* BEFORE SCREENSHOT */}
    <div className="rounded-xl border border-red-500/40 p-4">
      <h5 className="mb-3 font-semibold text-red-400">
        Before Correction
      </h5>

    <img
  src={`data:image/png;base64,${autoFixResult.before_screenshot}`}
  alt="Original website before accessibility correction"
  onClick={(event) => setZoomedScreenshot(event.currentTarget.src)}
  className="w-full cursor-zoom-in rounded-lg border-2 border-slate-500 hover:opacity-90"
/>
    </div>

    {/* AFTER SCREENSHOT */}
    <div className="rounded-xl border border-emerald-500/40 p-4">
      <h5 className="mb-3 font-semibold text-emerald-400">
        After Correction
      </h5>

     <img
  src={`data:image/png;base64,${autoFixResult.after_screenshot}`}
  alt="Website after automatic accessibility correction"
  onClick={(event) => setZoomedScreenshot(event.currentTarget.src)}
  className="w-full cursor-zoom-in rounded-lg border-2 border-emerald-500 hover:opacity-90"
/>
    </div>

  </div>

</div>


  </SectionCard>
)}

                <SectionCard className="mb-6">

                  <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">

                    <div>

                      <p className="mb-2 text-sm text-slate-400">
                        Automated Accessibility Screening Score
                      </p>

                      <div className="flex items-end gap-2">

                        <p
                          className={`text-6xl font-bold ${getScoreColor(score)}`}
                        >
                          {score === null ? "N/A" : score}
                        </p>

                        <p className="mb-2 text-xl text-slate-400">
                          / 100
                        </p>

                      </div>

                    </div>

                    <div className="md:text-right">

                      <p className="text-sm text-slate-400">
                        Overall Status
                      </p>

                      <p
                        className={`text-2xl font-bold ${getScoreColor(score)}`}
                      >
                        {result.score_status || getStatus(score)}
                      </p>

                    </div>

                  </div>


                  <div className="mt-7 h-4 w-full overflow-hidden rounded-full bg-slate-800">

                    <div
                      className="h-full rounded-full bg-blue-500 transition-all duration-700"
                      style={{
                        width: `${score ?? 0}%`,
                      }}
                    />

                  </div>


                  <p className="mt-4 text-sm text-slate-400">
                    This is an automated screening estimate,
                    not proof of full WCAG conformance. Manual
                    testing may also be needed.
                  </p>


                  {!axeCompleted && (
                    <p className="mt-3 text-sm text-yellow-300">
                      axe-core did not complete. The displayed
                      result uses the backend's custom checks.
                    </p>
                  )}

                </SectionCard>


                {/* SEVERITY CARDS */}

                <div className="mb-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">

                  {SEVERITIES.map((severity) => (
                    <SeverityCard
                      key={severity}
                      severity={severity}
                      count={severityCounts[severity]}
                    />
                  ))}
                  {/* ACCESSIBILITY ANALYTICS CHARTS */}

                  <AccessibilityCharts
                  issues={issues}
                  severityCounts={severityCounts}
                  history={history}
                  />  

                </div>


                {/* WEBSITE INFORMATION */}

                <SectionCard className="mb-6">

                  <p className="mb-2 text-slate-400">
                    Website
                  </p>

                  <a
                    href={result.url || url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="break-all text-xl font-semibold text-blue-400 hover:underline"
                  >
                    {result.url || url}
                  </a>


                  <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2">

                    <div>

                      <p className="text-slate-400">
                        Detected Issues (Unique Rules)
                      </p>

                      <p className="mt-2 text-5xl font-bold text-blue-400">
                        {result.total_rules ??
                          result.total_issues ??
                          issues.length}
                      </p>

                      <p className="mt-2 text-xs text-slate-500">
                        One rule may affect multiple elements.
                      </p>

                    </div>

                    <div>

                      <p className="text-slate-400">
                        Affected Elements
                      </p>

                      <p className="mt-2 text-5xl font-bold text-orange-400">
                        {result.affected_elements ?? "N/A"}
                      </p>

                    </div>

                  </div>

                </SectionCard>


                {/* WCAG SUMMARY */}

                <SectionCard>

                  <h3 className="mb-3 text-xl font-bold">
                    WCAG and Best-Practice Summary
                  </h3>

                  <p className="mb-5 text-sm text-slate-400">
                    Open Issues & Recommendations to see detailed
                    findings and suggested fixes.
                  </p>


                  {Object.keys(wcagBreakdown).length ? (

                    <div className="space-y-3">

                      {Object.entries(wcagBreakdown).map(
                        ([label, names]) => (

                          <div
                            key={label}
                            className="flex flex-col gap-2 rounded-xl bg-slate-800/60 p-4 md:flex-row md:items-center md:justify-between"
                          >

                            <div>

                              <p className="font-bold text-blue-300">
                                {label}
                              </p>

                              <p className="mt-1 text-sm text-slate-300">
                                {names.join(", ")}
                              </p>

                            </div>

                            <span className="font-bold">
                              {names.length} rule(s)
                            </span>

                          </div>

                        )
                      )}

                    </div>

                  ) : (

                    <p className="text-slate-400">
                      No WCAG rule details are available.
                    </p>

                  )}


                  <button
                    onClick={() => setCurrentPage("issues")}
                    className="mt-6 rounded-lg bg-blue-600 px-5 py-3 font-semibold hover:bg-blue-500"
                  >
                    Open Issues & Recommendations
                  </button>

                </SectionCard>


                {!axeCompleted && result.axe_scan?.error && (

                  <div className="mt-6 rounded-xl border border-yellow-800 bg-yellow-950/30 p-5">

                    <p className="font-semibold text-yellow-300">
                      axe-core scan did not complete.
                    </p>

                    <p className="mt-2 text-sm text-slate-300">
                      {result.axe_scan.error}
                    </p>

                  </div>

                )}

              </section>
            )}

          </>
        )}


        {/* =================================================
            COMPARE SCANS PAGE
        ================================================= */}

        {currentPage === "compare" && (

          <section>

            <div className="mb-7">

              <h2 className="text-3xl font-bold">
                Compare Scans
              </h2>

              <p className="mt-2 text-slate-400">
                Compare accessibility results of two different websites.
              </p>

            </div>


            <SectionCard>

              {history.length < 2 ? (

                <p className="text-slate-300">
                  You need at least two saved scans to compare results.
                  Scan two different websites first.
                </p>

              ) : (

                <>

                  <div className="grid grid-cols-1 gap-5 md:grid-cols-2">

                    {/* FIRST WEBSITE */}

                    <div>

                      <label
                        htmlFor="previous-scan"
                        className="mb-2 block text-sm font-semibold text-slate-300"
                      >
                        First Website
                      </label>

                      <select
                        id="previous-scan"
                        value={previousId}
                        onChange={(e) => {
                          setPreviousId(e.target.value);
                          setComparison(null);
                          setComparisonError("");
                        }}
                        className="w-full rounded-lg border border-slate-600 bg-[#020617] p-3 text-white"
                      >

                        <option value="">
                          Select first website
                        </option>

                        {history
                          .filter(
                            (item) =>
                              String(item.id) !== String(latestId)
                          )
                          .map((item) => (

                            <option
                              key={item.id}
                              value={String(item.id)}
                            >
                              {item.url} — {item.created_at}
                            </option>

                          ))}

                      </select>

                    </div>


                    {/* SECOND WEBSITE */}

                    <div>

                      <label
                        htmlFor="latest-scan"
                        className="mb-2 block text-sm font-semibold text-slate-300"
                      >
                        Second Website
                      </label>

                      <select
                        id="latest-scan"
                        value={latestId}
                        onChange={(e) => {
                          setLatestId(e.target.value);
                          setComparison(null);
                          setComparisonError("");
                        }}
                        className="w-full rounded-lg border border-slate-600 bg-[#020617] p-3 text-white"
                      >

                        <option value="">
                          Select second website
                        </option>

                        {history
                          .filter(
                            (item) =>
                              String(item.id) !== String(previousId)
                          )
                          .map((item) => (

                            <option
                              key={item.id}
                              value={String(item.id)}
                            >
                              {item.url} — {item.created_at}
                            </option>

                          ))}

                      </select>

                    </div>

                  </div>


                  <button
                    onClick={compareScans}
                    disabled={comparisonLoading}
                    className="mt-6 rounded-lg bg-blue-600 px-8 py-3 font-semibold hover:bg-blue-500 disabled:opacity-50"
                  >
                    {comparisonLoading
                      ? "Comparing..."
                      : "Compare Websites"}
                  </button>

                </>

              )}


              {comparisonError && (

                <div className="mt-5 rounded-lg border border-red-800 bg-red-950/40 p-4 text-red-300">
                  {comparisonError}
                </div>

              )}

            </SectionCard>


            {/* COMPARISON RESULTS */}

            {comparison && (

              <SectionCard className="mt-6">

                <h3 className="mb-3 text-xl font-bold">
                  Website Comparison Results
                </h3>

                <div className="mb-5 grid grid-cols-1 gap-3 md:grid-cols-2">

                  <div className="rounded-lg bg-slate-800/60 p-4">
                    <p className="text-sm text-slate-400">
                      First Website
                    </p>
                    <p className="mt-1 break-all font-semibold text-blue-300">
                      {comparison.previous.url}
                    </p>
                  </div>

                  <div className="rounded-lg bg-slate-800/60 p-4">
                    <p className="text-sm text-slate-400">
                      Second Website
                    </p>
                    <p className="mt-1 break-all font-semibold text-blue-300">
                      {comparison.latest.url}
                    </p>
                  </div>

                </div>


                {/* SCORE COMPARISON */}

                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">

                  <div className="rounded-xl bg-slate-800/70 p-5">

                    <p className="text-sm text-slate-400">
                      First Website Score
                    </p>

                    <p className="mt-2 text-4xl font-bold text-slate-300">
                      {comparison.oldScore ?? "N/A"}
                      {comparison.oldScore !== null ? "/100" : ""}
                    </p>

                  </div>


                  <div className="rounded-xl bg-slate-800/70 p-5">

                    <p className="text-sm text-slate-400">
                      Second Website Score
                    </p>

                    <p className="mt-2 text-4xl font-bold text-blue-400">
                      {comparison.newScore ?? "N/A"}
                      {comparison.newScore !== null ? "/100" : ""}
                    </p>

                  </div>


                  <div className="rounded-xl bg-slate-800/70 p-5">

                    <p className="text-sm text-slate-400">
                      Score Difference (Second − First)
                    </p>

                    <p
                      className={`mt-2 text-4xl font-bold ${
                        comparison.difference > 0
                          ? "text-green-400"
                          : comparison.difference < 0
                            ? "text-red-400"
                            : "text-yellow-300"
                      }`}
                    >
                      {comparison.difference === null
                        ? "N/A"
                        : `${
                            comparison.difference > 0 ? "+" : ""
                          }${comparison.difference}`}
                    </p>

                  </div>

                </div>


                {/* UNIQUE RULE COUNTS */}

                <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">

                  <div className="rounded-xl border border-orange-900 bg-orange-950/20 p-5">

                    <p className="font-semibold text-orange-300">
                      Rules Only in First Website
                    </p>

                    <p className="mt-2 text-4xl font-bold text-orange-400">
                      {comparison.fixed.length}
                    </p>

                  </div>


                  <div className="rounded-xl border border-red-900 bg-red-950/20 p-5">

                    <p className="font-semibold text-red-300">
                      Rules Only in Second Website
                    </p>

                    <p className="mt-2 text-4xl font-bold text-red-400">
                      {comparison.newIssues.length}
                    </p>

                  </div>


                  <div className="rounded-xl border border-blue-900 bg-blue-950/20 p-5">

                    <p className="font-semibold text-blue-300">
                      Common Rules
                    </p>

                    <p className="mt-2 text-4xl font-bold text-blue-400">
                      {comparison.commonRules.length}
                    </p>

                  </div>

                </div>


                {/* SEVERITY COMPARISON */}

                <div className="mt-8">

                  <h3 className="mb-4 text-lg font-bold">
                    Severity Comparison
                  </h3>

                  <div className="overflow-x-auto">

                    <table className="w-full text-left">

                      <thead>
                        <tr className="border-b border-slate-700 text-slate-400">
                          <th className="p-3">Severity</th>
                          <th className="p-3">First Website</th>
                          <th className="p-3">Second Website</th>
                          <th className="p-3">Difference</th>
                        </tr>
                      </thead>

                      <tbody>

                        {SEVERITIES.map((severity) => {

                          const oldCount = Number(
                            comparison.oldSeverity[severity] || 0
                          );

                          const newCount = Number(
                            comparison.newSeverity[severity] || 0
                          );

                          const difference =
                            newCount - oldCount;

                          return (

                            <tr
                              key={severity}
                              className="border-b border-slate-800"
                            >

                              <td className="p-3 capitalize">
                                {severity}
                              </td>

                              <td className="p-3">
                                {oldCount}
                              </td>

                              <td className="p-3">
                                {newCount}
                              </td>

                              <td
                                className={`p-3 font-semibold ${
                                  difference < 0
                                    ? "text-green-400"
                                    : difference > 0
                                      ? "text-red-400"
                                      : "text-slate-400"
                                }`}
                              >
                                {difference > 0 ? "+" : ""}
                                {difference}
                              </td>

                            </tr>

                          );

                        })}

                      </tbody>

                    </table>

                  </div>

                </div>


                {/* RULES ONLY IN FIRST WEBSITE */}

                <div className="mt-8">

                  <h3 className="mb-3 text-lg font-bold text-orange-300">
                    Rules Only in First Website
                  </h3>

                  {comparison.fixed.length ? (

                    comparison.fixed.map((issue) => (

                      <div
                        key={issue.id}
                        className="mb-2 rounded-lg border border-orange-900/50 bg-orange-950/20 p-4"
                      >

                        <p className="font-semibold">
                          {issue.name}
                        </p>

                        <p className="mt-1 text-xs text-slate-400">
                          {issue.id} · {issue.severity}
                        </p>

                      </div>

                    ))

                  ) : (

                    <p className="text-slate-400">
                      No unique rules were detected on the first website.
                    </p>

                  )}

                </div>


                {/* RULES ONLY IN SECOND WEBSITE */}

                <div className="mt-8">

                  <h3 className="mb-3 text-lg font-bold text-red-300">
                    Rules Only in Second Website
                  </h3>

                  {comparison.newIssues.length ? (

                    comparison.newIssues.map((issue) => (

                      <div
                        key={issue.id}
                        className="mb-2 rounded-lg border border-red-900/50 bg-red-950/20 p-4"
                      >

                        <p className="font-semibold">
                          {issue.name}
                        </p>

                        <p className="mt-1 text-xs text-slate-400">
                          {issue.id} · {issue.severity}
                        </p>

                      </div>

                    ))

                  ) : (

                    <p className="text-slate-400">
                      No unique rules were detected on the second website.
                    </p>

                  )}

                </div>


                {/* COMMON RULES */}

                <div className="mt-8">

                  <h3 className="mb-3 text-lg font-bold text-blue-300">
                    Common Accessibility Rules
                  </h3>

                  {comparison.commonRules.length ? (

                    comparison.commonRules.map((issue) => (

                      <div
                        key={issue.id}
                        className="mb-2 rounded-lg border border-blue-900/50 bg-blue-950/20 p-4"
                      >

                        <p className="font-semibold">
                          {issue.name}
                        </p>

                        <p className="mt-1 text-xs text-slate-400">
                          {issue.id} · {issue.severity}
                        </p>

                      </div>

                    ))

                  ) : (

                    <p className="text-slate-400">
                      No common accessibility rules were detected.
                    </p>

                  )}

                </div>


                <p className="mt-8 rounded-lg border border-slate-700 bg-slate-800/40 p-4 text-sm text-slate-400">
                  This comparison identifies accessibility rules
                  that are unique to or common between the two websites.
                  It compares automated scan results and does not prove
                  that one website is more accessible in every situation.
                  Manual testing may also be needed.
                </p>

              </SectionCard>

            )}

          </section>

        )}


        {/* =================================================
            SCAN HISTORY PAGE
        ================================================= */}

        {currentPage === "history" && (

          <section>

            <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">

              <div>

                <h2 className="text-3xl font-bold">
                  Scan History
                </h2>

                <p className="mt-2 text-slate-400">
                  Previous website scans stored in the database.
                </p>

              </div>


              <div className="flex flex-wrap gap-3">

                <button
                  onClick={loadHistory}
                  disabled={historyLoading}
                  className="rounded-lg border border-slate-600 px-4 py-2 font-semibold hover:bg-slate-800"
                >
                  {historyLoading
                    ? "Refreshing..."
                    : "Refresh"}
                </button>

                <button
                  onClick={clearHistory}
                  disabled={!history.length || clearingHistory}
                  className="rounded-lg bg-red-700 px-4 py-2 font-semibold hover:bg-red-600 disabled:opacity-40"
                >
                  {clearingHistory
                    ? "Clearing..."
                    : "Clear History"}
                </button>

              </div>

            </div>


            <SectionCard>

              {historyError && (

                <div className="mb-5 rounded-lg border border-red-800 bg-red-950/40 p-4 text-red-300">
                  {historyError}
                </div>

              )}


              {history.length ? (

                <div className="space-y-3">

                  {history.map((item) => (

                    <div
                      key={item.id}
                      className="flex flex-col gap-4 rounded-xl bg-slate-800/70 p-5 lg:flex-row lg:items-center lg:justify-between"
                    >

                      <div className="min-w-0 flex-1">

                        <p className="break-all text-lg font-semibold">
                          {item.url}
                        </p>

                        <p className="mt-1 text-sm text-slate-400">
                          {item.created_at
                            ? new Date(
                                item.created_at
                              ).toLocaleString()
                            : "Date unavailable"}
                        </p>

                        <p className="mt-1 text-xs text-slate-500">
                          Scan ID: {item.id}
                        </p>

                      </div>


                      <div className="flex flex-wrap items-center gap-5">

                        <div>

                          <p className="text-xs text-slate-400">
                            Score
                          </p>

                          <p className="text-xl font-bold text-blue-400">
                            {item.score ?? "N/A"}
                            {item.score !== null &&
                            item.score !== undefined
                              ? "/100"
                              : ""}
                          </p>

                        </div>


                        <div>

                          <p className="text-xs text-slate-400">
                            Rules
                          </p>

                          <p className="text-xl font-bold text-orange-400">
                            {item.total_issues ?? 0}
                          </p>

                        </div>


                        <button
                          onClick={() => viewScan(item.id)}
                          className="rounded-lg bg-blue-600 px-5 py-2 font-semibold hover:bg-blue-500"
                        >
                          View Results
                        </button>


                        <button
                          onClick={() => deleteScan(item.id)}
                          disabled={deletingId === item.id}
                          className="rounded-lg border border-red-800 px-3 py-2 text-red-300 hover:bg-red-950/50 disabled:opacity-50"
                        >
                          {deletingId === item.id
                            ? "Deleting..."
                            : "Delete"}
                        </button>

                      </div>

                    </div>

                  ))}

                </div>

              ) : (

                <div className="py-10 text-center">

                  <p className="text-lg text-slate-400">
                    {historyLoading
                      ? "Loading history..."
                      : "No scan history yet."}
                  </p>

                  <p className="mt-2 text-sm text-slate-500">
                    Scan a website to save its results in the database.
                  </p>

                </div>

              )}

            </SectionCard>

          </section>

        )}


        {/* =================================================
            ISSUES AND RECOMMENDATIONS PAGE
        ================================================= */}

        {currentPage === "issues" && (

          <section>

            <div className="mb-7">

              <h2 className="text-3xl font-bold">
                Issues & Recommendations
              </h2>

              <p className="mt-2 text-slate-400">
                Understand detected accessibility problems
                and how to fix them.
              </p>

            </div>


            {!result ? (

              <SectionCard>

                <h3 className="text-xl font-semibold">
                  No scan results available
                </h3>

                <p className="mt-2 text-slate-400">
                  Scan a website or open a saved scan from
                  Scan History first.
                </p>

                <button
                  onClick={() => setCurrentPage("dashboard")}
                  className="mt-5 rounded-lg bg-blue-600 px-6 py-3 font-semibold hover:bg-blue-500"
                >
                  Go to Dashboard
                </button>

              </SectionCard>

            ) : (

              <>

                <SectionCard className="mb-6">

                  <p className="text-sm text-slate-400">
                    Scanned website
                  </p>

                  <p className="mt-2 break-all font-semibold text-blue-400">
                    {result.url || url}
                  </p>


                  <div className="mt-5 flex flex-wrap gap-8">

                    <div>

                      <p className="text-sm text-slate-400">
                        Score
                      </p>

                      <p
                        className={`mt-1 text-3xl font-bold ${getScoreColor(score)}`}
                      >
                        {score === null
                          ? "N/A"
                          : `${score}/100`}
                      </p>

                    </div>


                    <div>

                      <p className="text-sm text-slate-400">
                        Detected Rules
                      </p>

                      <p className="mt-1 text-3xl font-bold">
                        {result.total_rules ??
                          result.total_issues ??
                          issues.length}
                      </p>

                    </div>

                  </div>

                </SectionCard>


                {issues.length ? (

                  <div className="space-y-5">

                    {issues.map((issue, index) => (

                      <IssueCard
                        key={`${issue.id}-${index}`}
                        issue={issue}
                        index={index}
                      />

                    ))}

                  </div>

                ) : (

                  <SectionCard>

                    <p className="font-semibold text-green-300">
                      No issues were returned by the available
                      automated checks.
                    </p>

                    <p className="mt-2 text-sm text-slate-400">
                      This does not guarantee full WCAG compliance.
                      Manual testing may still identify accessibility
                      barriers.
                    </p>

                  </SectionCard>

                )}


                {!axeCompleted && result.axe_scan?.error && (

                  <div className="mt-6 rounded-xl border border-yellow-800 bg-yellow-950/30 p-5">

                    <p className="font-semibold text-yellow-300">
                      axe-core scan did not complete.
                    </p>

                    <p className="mt-2 text-sm text-slate-300">
                      {result.axe_scan.error}
                    </p>

                  </div>

                )}

              </>

            )}

          </section>

        )}

      </main>


      {/* FOOTER */}

      <footer className="mt-16 border-t border-slate-800">

        <div className="mx-auto max-w-7xl px-6 py-6 text-center">

          <p className="text-sm text-slate-500">
            Digital Accessibility Evaluator • WCAG-based analysis
          </p>

        </div>

      </footer>

    </div>
  );
}

export default App;

