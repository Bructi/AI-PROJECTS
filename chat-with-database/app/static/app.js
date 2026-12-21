const PALETTE = ["#3ecf8e", "#171717", "#644fc1", "#24b47e", "#054cff", "#c7007e"];

const modelNameEl = document.getElementById("model-name");
const dbSelect = document.getElementById("db-select");
const activeDbLabel = document.getElementById("active-db-label");
const csvUpload = document.getElementById("csv-upload");
const openPgBtn = document.getElementById("open-pg-btn");
const pgDrawer = document.getElementById("pg-drawer");
const pgName = document.getElementById("pg-name");
const pgUrl = document.getElementById("pg-url");
const pgSaveBtn = document.getElementById("pg-save-btn");
const pgCancelBtn = document.getElementById("pg-cancel-btn");
const schemaList = document.getElementById("schema-list");
const tableCountEl = document.getElementById("table-count");
const historyWrap = document.getElementById("history-wrap");
const historyList = document.getElementById("history-list");

const studioEl = document.querySelector(".studio");
const toggleRailBtn = document.getElementById("toggle-rail-btn");
const queryForm = document.getElementById("query-form");
const questionInput = document.getElementById("question-input");
const clearInputBtn = document.getElementById("clear-input-btn");
const runBtn = document.getElementById("run-btn");
const starterChips = document.getElementById("starter-chips");
const errorBanner = document.getElementById("error-banner");

const emptyState = document.getElementById("empty-state");
const loadingState = document.getElementById("loading-state");
const resultStack = document.getElementById("result-stack");

const kpiStrip = document.getElementById("kpi-strip");
const insightText = document.getElementById("insight-text");
const followupChips = document.getElementById("followup-chips");
const chartCard = document.getElementById("chart-card");
const chartTitle = document.getElementById("chart-title");
const chartSubtitle = document.getElementById("chart-subtitle");
const chartCanvasWrap = document.getElementById("chart-canvas-wrap");
const chartEmpty = document.getElementById("chart-empty");
const chartCanvas = document.getElementById("result-chart");

const sqlCode = document.getElementById("sql-code");
const sqlMeta = document.getElementById("sql-meta");
const copySqlBtn = document.getElementById("copy-sql-btn");
const downloadCsvBtn = document.getElementById("download-csv-btn");
const tableFilter = document.getElementById("table-filter");
const tableMeta = document.getElementById("table-meta");
const tableHead = document.getElementById("table-head");
const tableBody = document.getElementById("table-body");

let currentResult = null;
let chartInstance = null;
let queryHistory = [];
let sortCol = null;
let sortAsc = true;

function showError(msg) {
  errorBanner.textContent = msg;
  errorBanner.hidden = false;
}

function clearError() {
  errorBanner.textContent = "";
  errorBanner.hidden = true;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function highlightSql(sql) {
  let html = escapeHtml(sql);
  html = html.replace(/('[^']*')/g, '<span class="sql-str">$1</span>');
  html = html.replace(
    /\b(SELECT|FROM|WHERE|JOIN|LEFT|RIGHT|INNER|ON|GROUP BY|ORDER BY|HAVING|LIMIT|AS|AND|OR|WITH|DISTINCT|DESC|ASC|CASE|WHEN|THEN|ELSE|END)\b/gi,
    (m) => `<span class="sql-kw">${m.toUpperCase()}</span>`
  );
  html = html.replace(
    /\b(SUM|COUNT|AVG|MIN|MAX|COALESCE|STRFTIME|ROUND|DATE_TRUNC)\b/gi,
    (m) => `<span class="sql-fn">${m.toUpperCase()}</span>`
  );
  return html;
}

async function loadHealth() {
  try {
    const res = await fetch("/api/health");
    const data = await res.json();
    modelNameEl.textContent = data.model || "Ready";
  } catch {
    modelNameEl.textContent = "Offline";
  }
}

async function loadDatabases(selectId = null) {
  const res = await fetch("/api/databases");
  const data = await res.json();
  dbSelect.innerHTML = "";
  for (const db of data.databases || []) {
    const opt = document.createElement("option");
    opt.value = db.id;
    opt.textContent = db.name;
    dbSelect.appendChild(opt);
  }
  if (selectId) dbSelect.value = selectId;
  activeDbLabel.textContent = dbSelect.options[dbSelect.selectedIndex]?.textContent || "Database";
  await loadSchema(dbSelect.value);
}

async function loadSchema(dbId) {
  schemaList.innerHTML = "";
  try {
    const res = await fetch(`/api/schema/${encodeURIComponent(dbId)}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Failed to load schema");
    renderSchema(data.tables || {});
  } catch (err) {
    showError(err.message);
  }
}

function renderSchema(tables) {
  schemaList.innerHTML = "";
  const entries = Object.entries(tables);
  tableCountEl.textContent = String(entries.length);

  entries.forEach(([tableName, cols], index) => {
    const isFirst = index === 0;
    const box = document.createElement("div");
    box.className = `schema-table${isFirst ? " open" : ""}`;

    const headerRow = document.createElement("div");
    headerRow.className = "schema-table-row";

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "schema-table-btn";

    const chev = document.createElement("span");
    chev.className = "schema-chevron";
    chev.textContent = "▸";

    const nameSpan = document.createElement("span");
    nameSpan.className = "schema-table-name";
    nameSpan.textContent = tableName;

    const countSpan = document.createElement("span");
    countSpan.className = "schema-table-count";
    countSpan.textContent = `${cols.length}`;
    btn.append(chev, nameSpan, countSpan);

    const previewBtn = document.createElement("button");
    previewBtn.type = "button";
    previewBtn.className = "schema-preview-btn";
    previewBtn.textContent = "Ask";
    previewBtn.title = `Query ${tableName}`;
    previewBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const q = `Show first 10 rows from ${tableName}`;
      questionInput.value = q;
      runQuery(q);
    });

    headerRow.append(btn, previewBtn);

    const colsWrap = document.createElement("div");
    colsWrap.className = "schema-cols";
    colsWrap.hidden = !isFirst;

    for (const col of cols) {
      const row = document.createElement("div");
      row.className = "schema-col";
      row.title = `Click to insert "${col.name}" into question`;
      const n = document.createElement("span");
      n.textContent = col.name;
      const t = document.createElement("span");
      t.className = "schema-col-type";
      t.textContent = col.type;
      row.append(n, t);
      row.addEventListener("click", () => {
        const cur = questionInput.value.trim();
        questionInput.value = cur ? `${cur} ${col.name}` : col.name;
        clearInputBtn.hidden = false;
        questionInput.focus();
      });
      colsWrap.appendChild(row);
    }

    btn.addEventListener("click", () => {
      const willOpen = colsWrap.hidden;
      colsWrap.hidden = !willOpen;
      box.classList.toggle("open", willOpen);
    });

    box.append(headerRow, colsWrap);
    schemaList.appendChild(box);
  });
}

function renderKpis(result) {
  kpiStrip.innerHTML = "";
  const items = [
    ["Rows returned", String(result.row_count)],
    ["Query latency", `${result.elapsed_ms} ms`],
  ];

  const yKeys = result.chart?.y_keys || [];
  if (yKeys.length > 0 && result.rows.length > 0) {
    const key = yKeys[0];
    const nums = result.rows.map((r) => Number(r[key])).filter((n) => !Number.isNaN(n));
    if (nums.length > 0) {
      const sum = nums.reduce((a, b) => a + b, 0);
      const max = Math.max(...nums);
      items.push([`Total ${key}`, sum.toLocaleString("en-IN", { maximumFractionDigits: 2 })]);
      items.push([`Peak ${key}`, max.toLocaleString("en-IN", { maximumFractionDigits: 2 })]);
    }
  }

  for (const [label, val] of items) {
    const card = document.createElement("div");
    card.className = "kpi-card";
    const lbl = document.createElement("div");
    lbl.className = "kpi-label";
    lbl.textContent = label;
    const v = document.createElement("div");
    v.className = "kpi-val";
    v.textContent = val;
    card.append(lbl, v);
    kpiStrip.appendChild(card);
  }
}

function renderChart(result, overrideType = null) {
  const cfg = result.chart || {};
  const selectedType = overrideType || cfg.type || "bar";
  const chartJsType = selectedType === "area" ? "line" : selectedType;
  const isArea = selectedType === "area";

  for (const btn of chartCard.querySelectorAll(".mode-pill")) {
    btn.classList.toggle("active", btn.dataset.type === selectedType);
  }

  if (chartInstance) {
    chartInstance.destroy();
    chartInstance = null;
  }

  if (
    selectedType === "none" ||
    !cfg.x_key ||
    !cfg.y_keys ||
    cfg.y_keys.length === 0 ||
    result.rows.length === 0
  ) {
    chartCanvasWrap.hidden = true;
    chartEmpty.hidden = false;
    chartTitle.textContent = "Visualization";
    chartSubtitle.textContent = "No chart for this view";
    return;
  }

  chartCanvasWrap.hidden = false;
  chartEmpty.hidden = true;
  chartTitle.textContent = cfg.title || result.question;
  chartSubtitle.textContent = `${cfg.y_keys.join(", ")} by ${cfg.x_key}`;

  const labels = result.rows.map((r) => String(r[cfg.x_key] ?? ""));
  const isCircular = chartJsType === "pie" || chartJsType === "doughnut";
  const useDualAxis = !isCircular && cfg.y_keys.length === 2;

  const datasets = cfg.y_keys.map((yKey, idx) => {
    const color = PALETTE[idx % PALETTE.length];
    return {
      label: yKey,
      yAxisID: useDualAxis && idx === 1 ? "y1" : "y",
      data: result.rows.map((r) => Number(r[yKey] ?? 0)),
      backgroundColor: isCircular
        ? labels.map((_, i) => PALETTE[i % PALETTE.length])
        : isArea
        ? "rgba(37, 99, 235, 0.16)"
        : color,
      borderColor: isCircular ? "#ffffff" : color,
      borderWidth: 2,
      tension: 0.32,
      fill: isArea,
      borderRadius: chartJsType === "bar" ? 6 : 0,
    };
  });

  const scales = isCircular
    ? {}
    : useDualAxis
    ? {
        y: { type: "linear", position: "left", beginAtZero: true, grid: { color: "#f1f5f9" } },
        y1: { type: "linear", position: "right", beginAtZero: true, grid: { drawOnChartArea: false } },
        x: { grid: { display: false } },
      }
    : {
        y: { beginAtZero: true, grid: { color: "#f1f5f9" } },
        x: { grid: { display: false } },
      };

  if (window.Chart) {
    chartInstance = new window.Chart(chartCanvas, {
      type: chartJsType,
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: isCircular || cfg.y_keys.length > 1,
            position: isCircular ? "right" : "top",
          },
        },
        scales,
      },
    });
  }
}

function getFilteredAndSortedRows() {
  if (!currentResult) return [];
  const cols = currentResult.columns || [];
  const term = tableFilter.value.trim().toLowerCase();

  let rows = [...(currentResult.rows || [])];
  if (term) {
    rows = rows.filter((r) =>
      cols.some((c) => String(r[c] ?? "").toLowerCase().includes(term))
    );
  }

  if (sortCol) {
    rows.sort((a, b) => {
      const va = a[sortCol];
      const vb = b[sortCol];
      if (typeof va === "number" && typeof vb === "number") {
        return sortAsc ? va - vb : vb - va;
      }
      return sortAsc
        ? String(va ?? "").localeCompare(String(vb ?? ""))
        : String(vb ?? "").localeCompare(String(va ?? ""));
    });
  }
  return rows;
}

function renderTable() {
  if (!currentResult) return;
  const columns = currentResult.columns || [];
  const rows = getFilteredAndSortedRows();
  tableHead.innerHTML = "";
  tableBody.innerHTML = "";
  tableMeta.textContent = `${rows.length} of ${currentResult.row_count} rows · Click headers to sort`;

  if (!columns.length) return;
  const numericCols = new Set(
    columns.filter((c) => (currentResult.rows || []).some((r) => typeof r[c] === "number"))
  );

  const headTr = document.createElement("tr");
  for (const col of columns) {
    const th = document.createElement("th");
    const arrow = sortCol === col ? (sortAsc ? " ↑" : " ↓") : "";
    th.textContent = `${col}${arrow}`;
    if (numericCols.has(col)) th.className = "num";
    th.addEventListener("click", () => {
      if (sortCol === col) {
        sortAsc = !sortAsc;
      } else {
        sortCol = col;
        sortAsc = true;
      }
      renderTable();
    });
    headTr.appendChild(th);
  }
  tableHead.appendChild(headTr);

  for (const row of rows) {
    const tr = document.createElement("tr");
    for (const col of columns) {
      const td = document.createElement("td");
      const val = row[col];
      if (numericCols.has(col)) td.className = "num";
      td.textContent = val === null || val === undefined ? "—" : String(val);
      tr.appendChild(td);
    }
    tableBody.appendChild(tr);
  }
}

function renderHistory() {
  if (queryHistory.length === 0) {
    historyWrap.hidden = true;
    return;
  }
  historyWrap.hidden = false;
  historyList.innerHTML = "";
  queryHistory.forEach((item, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `history-item${currentResult === item ? " active" : ""}`;
    btn.textContent = item.question;
    btn.title = item.question;
    btn.addEventListener("click", () => {
      questionInput.value = item.question;
      renderResult(queryHistory[idx], false);
    });
    historyList.appendChild(btn);
  });
}

function renderResult(result, pushToHistory = true) {
  currentResult = result;
  sortCol = null;
  sortAsc = true;
  tableFilter.value = "";

  if (pushToHistory) {
    queryHistory.unshift(result);
    if (queryHistory.length > 12) queryHistory.pop();
  }

  renderKpis(result);
  insightText.textContent = result.explanation;

  followupChips.innerHTML = "";
  const followUps = result.follow_ups || [];
  followupChips.hidden = followUps.length === 0;
  for (const fq of followUps) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "followup-chip";
    btn.textContent = fq;
    btn.addEventListener("click", () => {
      questionInput.value = fq;
      runQuery(fq);
    });
    followupChips.appendChild(btn);
  }

  sqlMeta.textContent = `${result.row_count} rows · ${result.elapsed_ms} ms`;
  sqlCode.innerHTML = highlightSql(result.sql);

  renderChart(result);
  renderTable();
  renderHistory();

  emptyState.hidden = true;
  loadingState.hidden = true;
  resultStack.hidden = false;
}

async function runQuery(question) {
  const q = question.trim();
  if (!q) return;
  clearError();

  runBtn.disabled = true;
  runBtn.textContent = "Running...";
  emptyState.hidden = true;
  resultStack.hidden = true;
  loadingState.hidden = false;

  try {
    const recentHistory = queryHistory.slice(0, 4).reverse().map((h) => ({
      question: h.question,
      sql: h.sql,
      explanation: h.explanation,
    }));
    const res = await fetch("/api/query", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question: q,
        db_id: dbSelect.value || "demo",
        history: recentHistory,
      }),
    });
    const payload = await res.json();
    if (!res.ok) throw new Error(payload.detail || "Query failed.");
    renderResult(payload, true);
  } catch (err) {
    loadingState.hidden = true;
    emptyState.hidden = false;
    showError(err.message || "Could not run query.");
  } finally {
    runBtn.disabled = false;
    runBtn.textContent = "Run query";
  }
}

queryForm.addEventListener("submit", (e) => {
  e.preventDefault();
  runQuery(questionInput.value);
});

starterChips.addEventListener("click", (e) => {
  const btn = e.target.closest(".chip");
  if (btn && btn.dataset.q) {
    questionInput.value = btn.dataset.q;
    runQuery(btn.dataset.q);
  }
});

dbSelect.addEventListener("change", () => {
  activeDbLabel.textContent = dbSelect.options[dbSelect.selectedIndex]?.textContent || "Database";
  loadSchema(dbSelect.value);
});

csvUpload.addEventListener("change", async () => {
  if (!csvUpload.files || !csvUpload.files[0]) return;
  clearError();
  const formData = new FormData();
  formData.append("file", csvUpload.files[0]);
  try {
    const res = await fetch("/api/upload", { method: "POST", body: formData });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Upload failed");
    await loadDatabases(data.database.id);
  } catch (err) {
    showError(err.message);
  } finally {
    csvUpload.value = "";
  }
});

openPgBtn.addEventListener("click", () => {
  pgDrawer.hidden = !pgDrawer.hidden;
});
pgCancelBtn.addEventListener("click", () => {
  pgDrawer.hidden = true;
});
pgSaveBtn.addEventListener("click", async () => {
  clearError();
  try {
    const res = await fetch("/api/connect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: pgName.value, connection_url: pgUrl.value }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Connection failed");
    pgDrawer.hidden = true;
    await loadDatabases(data.database.id);
  } catch (err) {
    showError(err.message);
  }
});

chartCard.addEventListener("click", (e) => {
  const btn = e.target.closest(".mode-pill");
  if (btn && currentResult) {
    renderChart(currentResult, btn.dataset.type);
  }
});

tableFilter.addEventListener("input", renderTable);

copySqlBtn.addEventListener("click", async () => {
  if (!currentResult) return;
  await navigator.clipboard.writeText(currentResult.sql);
  copySqlBtn.textContent = "Copied";
  setTimeout(() => (copySqlBtn.textContent = "Copy SQL"), 1400);
});

downloadCsvBtn.addEventListener("click", () => {
  if (!currentResult || !currentResult.columns.length) return;
  const cols = currentResult.columns;
  const rows = getFilteredAndSortedRows();
  const csvRows = [cols, ...rows.map((r) => cols.map((c) => r[c] ?? ""))];
  const csv = csvRows
    .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
    .join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "query-results.csv";
  a.click();
  URL.revokeObjectURL(url);
});

loadHealth();
loadDatabases();

toggleRailBtn.addEventListener("click", () => {
  const collapsed = studioEl.classList.toggle("rail-collapsed");
  toggleRailBtn.setAttribute("aria-expanded", String(!collapsed));
  toggleRailBtn.textContent = collapsed ? "Show sidebar" : "Hide sidebar";
});

questionInput.addEventListener("input", () => {
  clearInputBtn.hidden = !questionInput.value.trim();
});

clearInputBtn.addEventListener("click", () => {
  questionInput.value = "";
  clearInputBtn.hidden = true;
  questionInput.focus();
});

document.addEventListener("keydown", (e) => {
  if (e.key === "/" && document.activeElement.tagName !== "INPUT" && document.activeElement.tagName !== "TEXTAREA") {
    e.preventDefault();
    questionInput.focus();
  }
});
