import {
  exportResultsAsCsv,
  exportResultsAsJson,
  parseIdentifiers,
  SAMPLE_FIXTURE_TEXT,
                        
                        
} from "./lib/identifierParser.js";

                                                                  

const PAGE_SIZE = 50;
const DEBOUNCE_MS = 150;
const LONG_BATCH_THRESHOLD = 200;

const textarea = document.getElementById("identifier-input")                       ;
const inputMeta = document.getElementById("input-meta")                   ;

const btnCheck = document.getElementById("btn-check")                     ;
const btnSample = document.getElementById("btn-sample")                     ;
const btnClear = document.getElementById("btn-clear")                     ;
const btnCopyValid = document.getElementById("btn-copy-valid")                     ;
const btnExportCsv = document.getElementById("btn-export-csv")                     ;
const btnExportJson = document.getElementById("btn-export-json")                     ;

const kpiStrip = document.getElementById("kpi-strip")               ;
const kpiCards = Array.from(kpiStrip.querySelectorAll                (".kpi-card"));
const kpiTotal = document.getElementById("kpi-total")                   ;
const kpiValid = document.getElementById("kpi-valid")                   ;
const kpiInvalid = document.getElementById("kpi-invalid")                   ;
const kpiCompanies = document.getElementById("kpi-companies")                   ;
const kpiLlps = document.getElementById("kpi-llps")                   ;

const batchNotice = document.getElementById("batch-notice")                  ;
const longBatchBanner = document.getElementById("long-batch-banner")                  ;
const resultsBody = document.getElementById("results-body")                  ;
const paginationTop = document.getElementById("pagination-top")                  ;
const paginationBar = document.getElementById("pagination-bar")                  ;
const pageIndicator = document.getElementById("page-indicator")                   ;
const btnFirstPage = document.getElementById("btn-first-page")                     ;
const btnPrevPage = document.getElementById("btn-prev-page")                     ;
const btnNextPage = document.getElementById("btn-next-page")                     ;
const btnLastPage = document.getElementById("btn-last-page")                     ;

const filterPills = Array.from(
  document.querySelectorAll                   (".pill[data-filter]"),
);

let currentBatch                   = parseIdentifiers("");
let activeFilter             = "all";
let currentPage = 1;
let expandedLines = new Set        ();
let debounceTimer                    ;

function el                                       (
  tag   ,
  className         ,
  text         ,
)                           {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function getBadPositions(item                  )              {
  const bad = new Set        ();
  if (item.valid || !item.normalized) return bad;

  for (const err of item.errors) {
    switch (err.code) {
      case "LISTING_STATUS":
        bad.add(0);
        break;
      case "NIC_CODE":
        for (let i = 1; i < 6; i++) bad.add(i);
        break;
      case "STATE_FORMAT":
      case "STATE_CODE":
        bad.add(6);
        bad.add(7);
        break;
      case "YEAR_FORMAT":
      case "YEAR_RANGE":
        for (let i = 8; i < 12; i++) bad.add(i);
        break;
      case "COMPANY_TYPE_FORMAT":
      case "COMPANY_TYPE":
        for (let i = 12; i < 15; i++) bad.add(i);
        break;
      case "REG_NUMBER":
        for (let i = 15; i < 21; i++) bad.add(i);
        break;
      case "INVALID_LISTING_TYPE_COMBO":
        bad.add(0);
        bad.add(12);
        bad.add(13);
        bad.add(14);
        break;
      case "LLPIN_PREFIX":
        bad.add(0);
        bad.add(1);
        bad.add(2);
        break;
      case "LLPIN_NUMBER":
        for (let i = 4; i < 8; i++) bad.add(i);
        break;
      case "INVALID_CHARSET":
        for (let i = 0; i < item.normalized.length; i++) {
          if (!/[A-Z0-9-]/.test(item.normalized[i])) bad.add(i);
        }
        break;
      default:
        break;
    }
  }
  return bad;
}

function buildHighlightedCode(item                  )                  {
  const codeSpan = el("span", "row-code");
  const text = item.normalized || "(empty)";
  const badPositions = getBadPositions(item);

  if (badPositions.size === 0) {
    codeSpan.textContent = text;
    return codeSpan;
  }

  let buffer = "";
  let inBad = badPositions.has(0);

  const flush = (chunk        , isBad         ) => {
    if (!chunk) return;
    if (isBad) {
      codeSpan.append(el("mark", "seg-bad", chunk));
    } else {
      codeSpan.append(document.createTextNode(chunk));
    }
  };

  for (let i = 0; i < text.length; i++) {
    const charBad = badPositions.has(i);
    if (charBad !== inBad) {
      flush(buffer, inBad);
      buffer = "";
      inBad = charBad;
    }
    buffer += text[i];
  }
  flush(buffer, inBad);
  return codeSpan;
}

function buildPlainSummary(item                  )         {
  if (!item.valid) {
    return "This number failed structural checks. Review the highlighted characters and issues below before using it in filings or contracts.";
  }
  if (item.entityKind === "company" && item.decoded) {
    return `Valid ${item.decoded.listingStatus} ${item.decoded.entityType} registered in ${item.decoded.stateName} in ${item.decoded.year} (RoC filing #${item.decoded.registrationNumber}, NIC code ${item.decoded.industryCode}).`;
  }
  if (item.entityKind === "llp" && item.decoded) {
    return `Valid Limited Liability Partnership (LLP) in MCA series ${item.normalized.slice(0, 3)}, filing #${item.normalized.slice(4)}. Unlike CINs, LLPINs do not encode state, year, or industry.`;
  }
  return "Valid identifier.";
}

function getFixHint(item                  )                {
  if (item.valid || item.errors.length === 0) return null;
  const codes = new Set(item.errors.map((e) => e.code));
  if (codes.has("INVALID_CHARSET")) {
    return "Fix hint: Remove spaces or special symbols (e.g., copy-paste artifacts). Only A–Z, 0–9, and '-' (for LLPIN) are valid.";
  }
  if (codes.has("INVALID_LENGTH")) {
    return "Fix hint: A CIN must be exactly 21 characters with no spaces or hyphens; an LLPIN must be 8 characters formatted as AAA-1234.";
  }
  if (codes.has("LLPIN_FORMAT") || codes.has("LLPIN_PREFIX") || codes.has("LLPIN_NUMBER")) {
    return "Fix hint: Format LLPINs as 3 letters, a hyphen, and 4 digits (example: AAA-1234).";
  }
  if (codes.has("INVALID_LISTING_TYPE_COMBO")) {
    return "Fix hint: One Person Companies (OPC) cannot be listed; check if the first letter should be 'U' (Unlisted).";
  }
  return "Fix hint: Verify the highlighted segment against the original MCA Certificate of Incorporation or Master Data.";
}

function getFilteredResults(batch                  , filter            )                     {
  switch (filter) {
    case "valid":
      return batch.results.filter((r) => r.valid);
    case "invalid":
      return batch.results.filter((r) => !r.valid);
    case "company":
      return batch.results.filter((r) => r.entityKind === "company");
    case "llp":
      return batch.results.filter((r) => r.entityKind === "llp");
    default:
      return batch.results;
  }
}

function pulseKpis()       {
  for (const card of kpiCards) {
    card.classList.remove("is-updated");
    void card.offsetWidth;
    card.classList.add("is-updated");
  }
}

function updateSummaryUi(batch                  , animate = false)       {
  const { summary, results } = batch;
  const companyCount = results.filter((r) => r.entityKind === "company").length;
  const llpCount = results.filter((r) => r.entityKind === "llp").length;

  kpiTotal.textContent = summary.uniqueCount.toLocaleString();
  kpiValid.textContent = summary.validCount.toLocaleString();
  kpiInvalid.textContent = summary.invalidCount.toLocaleString();
  kpiCompanies.textContent = companyCount.toLocaleString();
  kpiLlps.textContent = llpCount.toLocaleString();
  if (animate && summary.uniqueCount > 0) pulseKpis();

  const rawLines = textarea.value.length === 0 ? 0 : summary.totalLines;
  inputMeta.textContent = `${rawLines.toLocaleString()} ${rawLines === 1 ? "line" : "lines"}`;

  const hasText = textarea.value.length > 0;
  const hasResults = summary.uniqueCount > 0;
  btnClear.disabled = !hasText;
  btnCopyValid.disabled = summary.validCount === 0;
  btnExportCsv.disabled = !hasResults;
  btnExportJson.disabled = !hasResults;

  const counts                             = {
    all: summary.uniqueCount,
    valid: summary.validCount,
    invalid: summary.invalidCount,
    company: companyCount,
    llp: llpCount,
  };
  for (const pill of filterPills) {
    const key = pill.dataset.filter              ;
    const countSpan = pill.querySelector                 (".pill-count");
    if (countSpan) countSpan.textContent = counts[key].toLocaleString();
  }

  const noticeParts           = [];
  if (summary.blankLinesSkipped > 0 && summary.uniqueCount > 0) {
    noticeParts.push(
      `Skipped ${summary.blankLinesSkipped.toLocaleString()} blank ${summary.blankLinesSkipped === 1 ? "line" : "lines"}`,
    );
  }
  if (summary.duplicateCount > 0) {
    const dupPreview = summary.duplicates
      .slice(0, 3)
      .map(
        (d) =>
          `${d.normalized} (line${d.duplicateLines.length > 1 ? "s" : ""} ${d.duplicateLines.join(", ")})`,
      )
      .join("; ");
    const more = summary.duplicates.length > 3 ? ` +${summary.duplicates.length - 3} more` : "";
    noticeParts.push(
      `Deduplicated ${summary.duplicateCount.toLocaleString()} ${summary.duplicateCount === 1 ? "entry" : "entries"}: ${dupPreview}${more}`,
    );
  }

  if (noticeParts.length > 0) {
    batchNotice.textContent = noticeParts.join(" · ");
    batchNotice.hidden = false;
  } else {
    batchNotice.hidden = true;
    batchNotice.textContent = "";
  }

  if (summary.uniqueCount >= LONG_BATCH_THRESHOLD) {
    longBatchBanner.textContent = `Long-batch view: ${summary.uniqueCount.toLocaleString()} unique identifiers parsed. Rendering ${PAGE_SIZE} rows per page for smooth performance.`;
    longBatchBanner.hidden = false;
  } else {
    longBatchBanner.hidden = true;
    longBatchBanner.textContent = "";
  }
}

function buildDetailNode(item                  )                 {
  const detail = el("div", "row-detail");
  detail.append(
    el(
      "p",
      item.valid ? "what-this-means" : "what-this-means is-invalid",
      buildPlainSummary(item),
    ),
  );

  if (item.decoded) {
    const grid = el("div", "detail-grid");
    const fields                          =
      item.entityKind === "company"
        ? [
            ["Stock Exchange Status", item.decoded.listingStatus ?? "—"],
            ["Industry Code (NIC)", item.decoded.industryCode ?? "—"],
            [
              "Registered State (RoC)",
              item.decoded.stateCode
                ? `${item.decoded.stateCode} — ${item.decoded.stateName ?? ""}`
                : "—",
            ],
            ["Incorporation Year", item.decoded.year !== null ? String(item.decoded.year) : "—"],
            ["Company Structure", item.decoded.entityType ?? "—"],
            ["RoC Filing Number", item.decoded.registrationNumber ?? "—"],
          ]
        : [
            ["Entity Structure", item.decoded.entityType ?? "—"],
            ["Series Prefix", item.normalized.slice(0, 3)],
            ["LLPIN", item.decoded.registrationNumber ?? "—"],
          ];

    for (const [label, value] of fields) {
      const cell = el("div", "detail-item");
      cell.append(el("span", "detail-label", label), el("span", "detail-val tabular", value));
      grid.append(cell);
    }
    detail.append(grid);
  }

  if (item.errors.length > 0) {
    const errList = el("ul", "issue-list is-error");
    for (const err of item.errors) {
      errList.append(el("li", undefined, err.message));
    }
    detail.append(errList);
  }

  const hint = getFixHint(item);
  if (hint) {
    detail.append(el("p", "fix-hint", hint));
  }

  if (item.warnings.length > 0) {
    const warnList = el("ul", "issue-list is-warn");
    for (const warn of item.warnings) {
      warnList.append(el("li", undefined, warn.message));
    }
    detail.append(warnList);
  }

  if (item.raw !== item.normalized) {
    const rawNote = el("p", "raw-note", "Raw input: ");
    rawNote.append(el("code", undefined, item.raw));
    detail.append(rawNote);
  }

  return detail;
}

function buildRowNode(item                  )                 {
  const row = el("div", "result-row");
  const isExpanded = expandedLines.has(item.lineNumber);

  const summaryBtn = el("button", "row-summary");
  summaryBtn.type = "button";
  summaryBtn.setAttribute("aria-expanded", String(isExpanded));

  const lineCol = el("span", "row-line tabular", `#${item.lineNumber}`);

  const mainCol = el("div", "row-main");
  const idLine = el("div", "row-id-line");
  idLine.append(buildHighlightedCode(item));

  let previewText = "";
  let previewError = false;
  if (!item.valid) {
    previewText = item.errors[0]?.message ?? "Invalid identifier";
    previewError = true;
  } else if (item.entityKind === "company" && item.decoded) {
    previewText = `${item.decoded.stateName} · ${item.decoded.year} · ${item.decoded.entityType}`;
  } else if (item.entityKind === "llp" && item.decoded) {
    previewText = item.decoded.entityType ?? "Limited Liability Partnership";
  }

  const preview = el(
    "span",
    previewError ? "row-preview is-error" : "row-preview",
    previewText,
  );
  mainCol.append(idLine, preview);

  const rightCol = el("div", "row-right");
  const kindLabel =
    item.entityKind === "company" ? "Company" : item.entityKind === "llp" ? "LLP" : "Unknown";
  rightCol.append(el("span", "kind-badge", kindLabel));

  if (!item.valid) {
    rightCol.append(el("span", "status-badge status-invalid", "Invalid"));
  } else if (item.warnings.length > 0) {
    rightCol.append(el("span", "status-badge status-warn", "Valid · Note"));
  } else {
    rightCol.append(el("span", "status-badge status-valid", "Valid"));
  }

  const chevron = el("span", "chevron");
  chevron.setAttribute("aria-hidden", "true");
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", "12");
  svg.setAttribute("height", "12");
  svg.setAttribute("viewBox", "0 0 12 12");
  svg.setAttribute("fill", "none");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "M2.5 4.5L6 8L9.5 4.5");
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-width", "1.5");
  path.setAttribute("stroke-linecap", "round");
  path.setAttribute("stroke-linejoin", "round");
  svg.append(path);
  chevron.append(svg);
  rightCol.append(chevron);
  summaryBtn.append(lineCol, mainCol, rightCol);

  const detailWrap = el("div", isExpanded ? "row-detail-wrap is-open" : "row-detail-wrap");
  const detailInner = el("div", "row-detail-inner");
  if (isExpanded) {
    detailInner.append(buildDetailNode(item));
  }
  detailWrap.append(detailInner);

  summaryBtn.addEventListener("click", () => {
    const nextExpanded = !expandedLines.has(item.lineNumber);
    if (nextExpanded) {
      expandedLines.add(item.lineNumber);
      if (detailInner.childElementCount === 0) {
        detailInner.append(buildDetailNode(item));
      }
      detailWrap.classList.add("is-open");
    } else {
      expandedLines.delete(item.lineNumber);
      detailWrap.classList.remove("is-open");
    }
    summaryBtn.setAttribute("aria-expanded", String(nextExpanded));
  });

  row.append(summaryBtn, detailWrap);
  return row;
}

function renderEmptyState()       {
  const empty = el("div", "empty-state");
  const hasOnlyBlanks = textarea.value.length > 0;
  empty.append(
    el(
      "p",
      "empty-title",
      hasOnlyBlanks ? "Only blank lines detected" : "Ready to check CINs and LLPINs",
    ),
    el(
      "p",
      "empty-desc",
      hasOnlyBlanks
        ? "Add at least one 21-character CIN or 8-character LLPIN to validate."
        : "Paste company CINs or LLPINs above, or click Load sample batch to see valid decoding, duplicate detection, and field-level error highlights.",
    ),
  );

  if (!hasOnlyBlanks) {
    const examples = el("div", "empty-examples");
    examples.append(
      el("span", "example-chip", "L17110MH1973PLC019786"),
      el("span", "example-chip", "U72900KA2018PTC112233"),
      el("span", "example-chip", "AAA-1234"),
    );
    empty.append(examples);
  }

  resultsBody.append(empty);
}

function renderResults()       {
  const filtered = getFilteredResults(currentBatch, activeFilter);
  const totalFiltered = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / PAGE_SIZE));
  if (currentPage > totalPages) currentPage = totalPages;

  resultsBody.replaceChildren();

  if (currentBatch.summary.uniqueCount === 0) {
    renderEmptyState();
    paginationTop.hidden = true;
    paginationBar.hidden = true;
    return;
  }

  if (totalFiltered === 0) {
    const empty = el("div", "empty-state");
    empty.append(
      el("p", "empty-title", "No matching entries"),
      el("p", "empty-desc", "Try switching the filter pill above to view other results."),
    );
    resultsBody.append(empty);
    paginationTop.hidden = true;
    paginationBar.hidden = true;
    return;
  }

  const startIdx = (currentPage - 1) * PAGE_SIZE;
  const pageItems = filtered.slice(startIdx, startIdx + PAGE_SIZE);
  const fragment = document.createDocumentFragment();
  for (const item of pageItems) {
    fragment.append(buildRowNode(item));
  }
  resultsBody.append(fragment);

  const endIdx = startIdx + pageItems.length;
  if (totalPages > 1) {
    paginationTop.textContent = `Showing ${startIdx + 1}–${endIdx} of ${totalFiltered.toLocaleString()}`;
    paginationTop.hidden = false;
    paginationBar.hidden = false;
    pageIndicator.textContent = `Page ${currentPage} of ${totalPages}`;
    btnFirstPage.disabled = currentPage <= 1;
    btnPrevPage.disabled = currentPage <= 1;
    btnNextPage.disabled = currentPage >= totalPages;
    btnLastPage.disabled = currentPage >= totalPages;
  } else {
    paginationTop.hidden = true;
    paginationBar.hidden = true;
  }
}

function runParse(animate = true)       {
  currentBatch = parseIdentifiers(textarea.value);
  currentPage = 1;
  expandedLines.clear();
  updateSummaryUi(currentBatch, animate);
  renderResults();
}

function scheduleParse()       {
  window.clearTimeout(debounceTimer);
  debounceTimer = window.setTimeout(() => runParse(true), DEBOUNCE_MS);
}

function downloadFile(filename        , content        , mimeType        )       {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

textarea.addEventListener("input", scheduleParse);

btnCheck.addEventListener("click", () => {
  window.clearTimeout(debounceTimer);
  runParse(true);
  if (window.innerWidth < 640) {
    kpiStrip.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
});

btnSample.addEventListener("click", () => {
  textarea.value = SAMPLE_FIXTURE_TEXT;
  runParse(true);
});

btnClear.addEventListener("click", () => {
  textarea.value = "";
  activeFilter = "all";
  for (const pill of filterPills) {
    const active = pill.dataset.filter === "all";
    pill.classList.toggle("active", active);
    pill.setAttribute("aria-pressed", String(active));
  }
  runParse(false);
  textarea.focus();
});

btnCopyValid.addEventListener("click", async () => {
  const validIds = currentBatch.results
    .filter((r) => r.valid)
    .map((r) => r.normalized)
    .join("\n");
  if (!validIds) return;

  try {
    await navigator.clipboard.writeText(validIds);
    const original = btnCopyValid.textContent;
    btnCopyValid.textContent = "Copied!";
    window.setTimeout(() => {
      btnCopyValid.textContent = original;
    }, 1400);
  } catch {
    // Fallback ignored if clipboard permission denied
  }
});

btnExportCsv.addEventListener("click", () => {
  downloadFile(
    "filesure-cin-llpin-results.csv",
    exportResultsAsCsv(currentBatch),
    "text/csv;charset=utf-8",
  );
});

btnExportJson.addEventListener("click", () => {
  downloadFile(
    "filesure-cin-llpin-results.json",
    exportResultsAsJson(currentBatch),
    "application/json;charset=utf-8",
  );
});

for (const pill of filterPills) {
  pill.addEventListener("click", () => {
    const nextFilter = (pill.dataset.filter              ) || "all";
    if (nextFilter === activeFilter) return;
    activeFilter = nextFilter;
    currentPage = 1;
    for (const p of filterPills) {
      const isSelected = p === pill;
      p.classList.toggle("active", isSelected);
      p.setAttribute("aria-pressed", String(isSelected));
    }
    renderResults();
  });
}

btnFirstPage.addEventListener("click", () => {
  if (currentPage > 1) {
    currentPage = 1;
    renderResults();
  }
});

btnPrevPage.addEventListener("click", () => {
  if (currentPage > 1) {
    currentPage--;
    renderResults();
  }
});

btnNextPage.addEventListener("click", () => {
  const totalPages = Math.ceil(getFilteredResults(currentBatch, activeFilter).length / PAGE_SIZE);
  if (currentPage < totalPages) {
    currentPage++;
    renderResults();
  }
});

btnLastPage.addEventListener("click", () => {
  const totalPages = Math.ceil(getFilteredResults(currentBatch, activeFilter).length / PAGE_SIZE);
  if (currentPage < totalPages) {
    currentPage = totalPages;
    renderResults();
  }
});

updateSummaryUi(currentBatch, false);
renderResults();
