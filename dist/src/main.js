import {
  exportResultsAsCsv,
  exportResultsAsJson,
  parseIdentifiers,
  SAMPLE_FIXTURE_TEXT,
                        
                        
} from "./lib/identifierParser.js";

                                                                  

const PAGE_SIZE = 50;
const DEBOUNCE_MS = 150;

const textarea = document.getElementById("identifier-input")                       ;
const inputMeta = document.getElementById("input-meta")                   ;

const btnSample = document.getElementById("btn-sample")                     ;
const btnClear = document.getElementById("btn-clear")                     ;
const btnCopyValid = document.getElementById("btn-copy-valid")                     ;
const btnExportCsv = document.getElementById("btn-export-csv")                     ;
const btnExportJson = document.getElementById("btn-export-json")                     ;

const kpiTotal = document.getElementById("kpi-total")                   ;
const kpiValid = document.getElementById("kpi-valid")                   ;
const kpiInvalid = document.getElementById("kpi-invalid")                   ;
const kpiCompanies = document.getElementById("kpi-companies")                   ;
const kpiLlps = document.getElementById("kpi-llps")                   ;

const batchNotice = document.getElementById("batch-notice")                  ;
const resultsBody = document.getElementById("results-body")                  ;
const paginationTop = document.getElementById("pagination-top")                  ;
const paginationBar = document.getElementById("pagination-bar")                  ;
const pageIndicator = document.getElementById("page-indicator")                   ;
const btnPrevPage = document.getElementById("btn-prev-page")                     ;
const btnNextPage = document.getElementById("btn-next-page")                     ;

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

function updateSummaryUi(batch                  )       {
  const { summary, results } = batch;
  const companyCount = results.filter((r) => r.entityKind === "company").length;
  const llpCount = results.filter((r) => r.entityKind === "llp").length;

  kpiTotal.textContent = String(summary.uniqueCount);
  kpiValid.textContent = String(summary.validCount);
  kpiInvalid.textContent = String(summary.invalidCount);
  kpiCompanies.textContent = String(companyCount);
  kpiLlps.textContent = String(llpCount);

  const rawLines = textarea.value.length === 0 ? 0 : summary.totalLines;
  inputMeta.textContent = `${rawLines.toLocaleString()} ${rawLines === 1 ? "line" : "lines"}`;

  const hasText = textarea.value.trim().length > 0;
  const hasResults = summary.uniqueCount > 0;
  btnClear.disabled = !hasText && textarea.value.length === 0;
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
    if (countSpan) countSpan.textContent = String(counts[key]);
  }

  const noticeParts           = [];
  if (summary.blankLinesSkipped > 0 && summary.uniqueCount > 0) {
    noticeParts.push(
      `Skipped ${summary.blankLinesSkipped} blank ${summary.blankLinesSkipped === 1 ? "line" : "lines"}`,
    );
  }
  if (summary.duplicateCount > 0) {
    const dupPreview = summary.duplicates
      .slice(0, 3)
      .map((d) => `${d.normalized} (line${d.duplicateLines.length > 1 ? "s" : ""} ${d.duplicateLines.join(", ")})`)
      .join("; ");
    const more = summary.duplicates.length > 3 ? ` +${summary.duplicates.length - 3} more` : "";
    noticeParts.push(
      `Deduplicated ${summary.duplicateCount} ${summary.duplicateCount === 1 ? "entry" : "entries"}: ${dupPreview}${more}`,
    );
  }

  if (noticeParts.length > 0) {
    batchNotice.textContent = noticeParts.join(" · ");
    batchNotice.hidden = false;
  } else {
    batchNotice.hidden = true;
    batchNotice.textContent = "";
  }
}

function buildDetailNode(item                  )                 {
  const detail = el("div", "row-detail");

  if (item.decoded) {
    const grid = el("div", "detail-grid");
    const fields                          =
      item.entityKind === "company"
        ? [
            ["Listing Status", item.decoded.listingStatus ?? "—"],
            ["NIC / Industry", item.decoded.industryCode ?? "—"],
            [
              "State / UT",
              item.decoded.stateCode
                ? `${item.decoded.stateCode} — ${item.decoded.stateName ?? ""}`
                : "—",
            ],
            ["Year", item.decoded.year !== null ? String(item.decoded.year) : "—"],
            ["Entity Type", item.decoded.entityType ?? "—"],
            ["Registration No.", item.decoded.registrationNumber ?? "—"],
          ]
        : [
            ["Entity Type", item.decoded.entityType ?? "—"],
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
  idLine.append(el("span", "row-code", item.normalized || "(empty)"));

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

  rightCol.append(el("span", "chevron", "▾"));
  summaryBtn.append(lineCol, mainCol, rightCol);

  let detailNode                        = isExpanded ? buildDetailNode(item) : null;

  summaryBtn.addEventListener("click", () => {
    const nextExpanded = !expandedLines.has(item.lineNumber);
    if (nextExpanded) {
      expandedLines.add(item.lineNumber);
      detailNode = buildDetailNode(item);
      row.append(detailNode);
    } else {
      expandedLines.delete(item.lineNumber);
      detailNode?.remove();
      detailNode = null;
    }
    summaryBtn.setAttribute("aria-expanded", String(nextExpanded));
  });

  row.append(summaryBtn);
  if (detailNode) row.append(detailNode);
  return row;
}

function renderResults()       {
  const filtered = getFilteredResults(currentBatch, activeFilter);
  const totalFiltered = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / PAGE_SIZE));
  if (currentPage > totalPages) currentPage = totalPages;

  resultsBody.replaceChildren();

  if (currentBatch.summary.uniqueCount === 0) {
    const empty = el("div", "empty-state");
    const hasOnlyBlanks = textarea.value.length > 0;
    empty.append(
      el(
        "p",
        "empty-title",
        hasOnlyBlanks ? "Only blank lines detected" : "No identifiers pasted yet",
      ),
      el(
        "p",
        "empty-desc",
        hasOnlyBlanks
          ? "Add at least one 21-character CIN or 8-character LLPIN to validate."
          : "Paste CINs or LLPINs above, or click Load sample batch to inspect field-level decoding and error checks.",
      ),
    );
    resultsBody.append(empty);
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
    paginationTop.textContent = `Showing ${startIdx + 1}–${endIdx} of ${totalFiltered}`;
    paginationTop.hidden = false;
    paginationBar.hidden = false;
    pageIndicator.textContent = `Page ${currentPage} of ${totalPages}`;
    btnPrevPage.disabled = currentPage <= 1;
    btnNextPage.disabled = currentPage >= totalPages;
  } else {
    paginationTop.hidden = true;
    paginationBar.hidden = true;
  }
}

function runParse()       {
  currentBatch = parseIdentifiers(textarea.value);
  currentPage = 1;
  expandedLines.clear();
  updateSummaryUi(currentBatch);
  renderResults();
}

function scheduleParse()       {
  window.clearTimeout(debounceTimer);
  debounceTimer = window.setTimeout(runParse, DEBOUNCE_MS);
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

btnSample.addEventListener("click", () => {
  textarea.value = SAMPLE_FIXTURE_TEXT;
  runParse();
});

btnClear.addEventListener("click", () => {
  textarea.value = "";
  activeFilter = "all";
  for (const pill of filterPills) {
    const active = pill.dataset.filter === "all";
    pill.classList.toggle("active", active);
    pill.setAttribute("aria-pressed", String(active));
  }
  runParse();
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
  downloadFile("filesure-cin-llpin-results.csv", exportResultsAsCsv(currentBatch), "text/csv;charset=utf-8");
});

btnExportJson.addEventListener("click", () => {
  downloadFile("filesure-cin-llpin-results.json", exportResultsAsJson(currentBatch), "application/json;charset=utf-8");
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

updateSummaryUi(currentBatch);
renderResults();
