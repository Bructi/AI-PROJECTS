const TYPE_COLORS = {
  Concept: "#6366f1",
  Technology: "#0ea5e9",
  Person: "#f59e0b",
  Organization: "#10b981",
  Event: "#ec4899",
  Location: "#8b5cf6",
  Document: "#64748b",
};

const shell = document.querySelector(".shell");
const toggleRailBtn = document.getElementById("toggle-rail-btn");
const themeToggleBtn = document.getElementById("theme-toggle-btn");
const modelNameEl = document.getElementById("model-name");

const tabUrl = document.getElementById("tab-url");
const tabFile = document.getElementById("tab-file");
const tabText = document.getElementById("tab-text");
const paneUrl = document.getElementById("pane-url");
const paneFile = document.getElementById("pane-file");
const paneText = document.getElementById("pane-text");

const urlInput = document.getElementById("url-input");
const dropzone = document.getElementById("dropzone");
const fileInput = document.getElementById("file-input");
const browseBtn = document.getElementById("browse-btn");
const fileLabel = document.getElementById("file-label");
const textInput = document.getElementById("text-input");
const mergeRow = document.getElementById("merge-row");
const mergeCheckbox = document.getElementById("merge-checkbox");
const buildBtn = document.getElementById("build-btn");
const errorBanner = document.getElementById("error-banner");

const legendBlock = document.getElementById("legend-block");
const typePills = document.getElementById("type-pills");
const hubsBlock = document.getElementById("hubs-block");
const hubPills = document.getElementById("hub-pills");
const pathBlock = document.getElementById("path-block");
const pathFrom = document.getElementById("path-from");
const pathTo = document.getElementById("path-to");
const findPathBtn = document.getElementById("find-path-btn");
const resetViewBtn = document.getElementById("reset-view-btn");
const pathResult = document.getElementById("path-result");

const graphTitleEl = document.getElementById("graph-title");
const graphStatsEl = document.getElementById("graph-stats");
const barControls = document.getElementById("bar-controls");
const nodeSearch = document.getElementById("node-search");
const layoutSelect = document.getElementById("layout-select");
const zoomInBtn = document.getElementById("zoom-in-btn");
const zoomOutBtn = document.getElementById("zoom-out-btn");
const fitBtn = document.getElementById("fit-btn");
const exportPngBtn = document.getElementById("export-png-btn");
const exportMdBtn = document.getElementById("export-md-btn");
const exportCypherBtn = document.getElementById("export-cypher-btn");
const exportJsonBtn = document.getElementById("export-json-btn");
const toggleAskBtn = document.getElementById("toggle-ask-btn");

const emptyOverlay = document.getElementById("empty-overlay");
const loadingOverlay = document.getElementById("loading-overlay");
const summaryPill = document.getElementById("summary-pill");
const summaryBody = document.getElementById("summary-body");
const summaryToggleBtn = document.getElementById("summary-toggle-btn");

const inspector = document.getElementById("inspector");
const inspNodeTab = document.getElementById("insp-node-tab");
const inspAskTab = document.getElementById("insp-ask-tab");
const inspCloseBtn = document.getElementById("insp-close-btn");
const inspNodePane = document.getElementById("insp-node-pane");
const inspAskPane = document.getElementById("insp-ask-pane");

const nodeEmpty = document.getElementById("node-empty");
const nodeDetail = document.getElementById("node-detail");
const nodeTypeEl = document.getElementById("node-type");
const nodeLabelEl = document.getElementById("node-label");
const nodeDescEl = document.getElementById("node-desc");
const nodeRelsEl = document.getElementById("node-rels");
const focusNodeBtn = document.getElementById("focus-node-btn");
const askAboutNodeBtn = document.getElementById("ask-about-node-btn");

const askMessages = document.getElementById("ask-messages");
const askChips = document.getElementById("ask-chips");
const askForm = document.getElementById("ask-form");
const askInput = document.getElementById("ask-input");
const askSendBtn = document.getElementById("ask-send-btn");

let activeSourceTab = "url";
let selectedFile = null;
let currentGraph = null;
let cy = null;
let activeTypeFilter = null;
let selectedNodeId = "";
let selectedNodeLabel = "";
let askHistory = [];
let currentTheme = localStorage.getItem("graphcraft_theme") || "dark";

function applyTheme(theme) {
  currentTheme = theme === "light" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", currentTheme);
  localStorage.setItem("graphcraft_theme", currentTheme);
  themeToggleBtn.textContent = currentTheme === "light" ? "Dark mode" : "Light mode";
  if (cy) {
    cy.style(getCyStyles());
  }
}

function getCyStyles() {
  const isLight = currentTheme === "light";
  return [
    {
      selector: "node",
      style: {
        "background-color": "data(color)",
        label: "data(label)",
        color: isLight ? "#0f172a" : "#f7f8f8",
        "font-size": "12px",
        "font-weight": 600,
        "font-family": "Inter, sans-serif",
        "text-valign": "bottom",
        "text-margin-y": 6,
        "text-outline-color": isLight ? "#f6f8fc" : "#010102",
        "text-outline-width": 2.5,
        width: "data(size)",
        height: "data(size)",
        "border-width": 2,
        "border-color": isLight ? "#ffffff" : "#0f1011",
      },
    },
    {
      selector: "edge",
      style: {
        width: 1.6,
        "line-color": isLight ? "#cbd5e1" : "#34343a",
        "target-arrow-color": isLight ? "#4f46e5" : "#5e6ad2",
        "target-arrow-shape": "triangle",
        "curve-style": "bezier",
        label: "data(label)",
        "font-size": "9px",
        color: isLight ? "#475569" : "#8a8f98",
        "text-rotation": "autorotate",
        "text-background-color": isLight ? "#f6f8fc" : "#010102",
        "text-background-opacity": 0.88,
        "text-background-padding": "2px",
      },
    },
    {
      selector: ".dimmed",
      style: { opacity: 0.16 },
    },
    {
      selector: ".highlighted",
      style: {
        "border-color": isLight ? "#0f172a" : "#ffffff",
        "border-width": 3,
      },
    },
  ];
}

function showError(msg) {
  errorBanner.textContent = msg;
  errorBanner.hidden = false;
}

function clearError() {
  errorBanner.textContent = "";
  errorBanner.hidden = true;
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

function switchSourceTab(tab) {
  activeSourceTab = tab;
  clearError();
  const map = {
    url: [tabUrl, paneUrl],
    file: [tabFile, paneFile],
    text: [tabText, paneText],
  };
  for (const [key, [btn, pane]] of Object.entries(map)) {
    const on = key === tab;
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-selected", String(on));
    pane.hidden = !on;
  }
}

function switchInspectorTab(tab) {
  inspector.hidden = false;
  const isAsk = tab === "ask";
  inspNodeTab.classList.toggle("active", !isAsk);
  inspAskTab.classList.toggle("active", isAsk);
  inspNodePane.hidden = isAsk;
  inspAskPane.hidden = !isAsk;
  if (cy) setTimeout(() => cy.resize(), 50);
}

function renderMarkdownInto(el, md) {
  const raw = String(md || "");
  if (window.marked && window.DOMPurify) {
    el.innerHTML = window.DOMPurify.sanitize(window.marked.parse(raw, { breaks: true, gfm: true }));
  } else {
    el.textContent = raw;
  }
}

function renderTypePills(graph) {
  const counts = {};
  for (const n of graph.nodes) {
    counts[n.type] = (counts[n.type] || 0) + 1;
  }
  typePills.innerHTML = "";
  legendBlock.hidden = graph.nodes.length === 0;

  for (const [type, count] of Object.entries(counts)) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `type-pill${activeTypeFilter === type ? " active" : ""}`;
    const dot = document.createElement("span");
    dot.className = "type-dot";
    dot.style.background = TYPE_COLORS[type] || "#94a3b8";
    const text = document.createElement("span");
    text.textContent = `${type} (${count})`;
    btn.append(dot, text);

    btn.addEventListener("click", () => {
      activeTypeFilter = activeTypeFilter === type ? null : type;
      renderTypePills(currentGraph);
      applyGraphFilter();
    });
    typePills.appendChild(btn);
  }
}

function applyGraphFilter() {
  if (!cy) return;
  const search = nodeSearch.value.trim().toLowerCase();
  cy.elements().removeClass("dimmed highlighted");

  if (!activeTypeFilter && !search) return;

  const matched = cy.nodes().filter((n) => {
    const matchType = !activeTypeFilter || n.data("type") === activeTypeFilter;
    const matchSearch = !search || n.data("label").toLowerCase().includes(search);
    return matchType && matchSearch;
  });

  cy.elements().addClass("dimmed");
  matched.removeClass("dimmed").addClass("highlighted");
  matched.connectedEdges().removeClass("dimmed");
}

function showNodeInspector(nodeData) {
  selectedNodeId = nodeData.id;
  selectedNodeLabel = nodeData.label;
  nodeEmpty.hidden = true;
  nodeDetail.hidden = false;
  nodeTypeEl.textContent = nodeData.type;
  nodeTypeEl.style.background = `${TYPE_COLORS[nodeData.type] || "#5e6ad2"}28`;
  nodeTypeEl.style.color = TYPE_COLORS[nodeData.type] || "#c7d2fe";
  nodeLabelEl.textContent = nodeData.label;
  nodeDescEl.textContent = nodeData.description || "No description provided.";

  nodeRelsEl.innerHTML = "";
  const nodeMap = new Map(currentGraph.nodes.map((n) => [n.id, n]));
  const related = currentGraph.edges.filter(
    (e) => e.source === nodeData.id || e.target === nodeData.id
  );

  for (const edge of related) {
    const isOut = edge.source === nodeData.id;
    const otherId = isOut ? edge.target : edge.source;
    const other = nodeMap.get(otherId);
    if (!other) continue;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "rel-item";
    btn.innerHTML = isOut
      ? `<span class="rel-tag">${edge.relation}</span> → ${other.label}`
      : `${other.label} → <span class="rel-tag">${edge.relation}</span>`;
    btn.addEventListener("click", () => {
      const targetCyNode = cy.getElementById(other.id);
      if (targetCyNode.length) {
        cy.animate({ center: { eles: targetCyNode }, zoom: 1.4 }, { duration: 250 });
        showNodeInspector(other);
      }
    });
    nodeRelsEl.appendChild(btn);
  }

  switchInspectorTab("node");
}

function getLayoutOptions(name) {
  const base = {
    name,
    animate: true,
    animationDuration: 450,
    fit: true,
    padding: 55,
    stop: () => {
      if (cy) cy.fit(null, 50);
    },
  };
  if (name === "cose") {
    return {
      ...base,
      nodeRepulsion: () => 14000,
      idealEdgeLength: () => 145,
      edgeElasticity: () => 100,
      nestingFactor: 1.2,
      gravity: 0.22,
      numIter: 1200,
      nodeOverlap: 28,
      componentSpacing: 90,
    };
  }
  if (name === "breadthfirst") {
    return { ...base, directed: true, spacingFactor: 1.7, avoidOverlap: true, nodeDimensionsIncludeLabels: true };
  }
  if (name === "concentric") {
    return {
      ...base,
      minNodeSpacing: 65,
      spacingFactor: 1.5,
      avoidOverlap: true,
      nodeDimensionsIncludeLabels: true,
      concentric: (node) => node.degree(),
      levelWidth: () => 2,
    };
  }
  return { ...base, spacingFactor: 1.45, avoidOverlap: true, nodeDimensionsIncludeLabels: true };
}

function renderHubsAndPathControls(graph, degree) {
  const sorted = [...graph.nodes].sort((a, b) => (degree[b.id] || 0) - (degree[a.id] || 0));
  hubPills.innerHTML = "";
  hubsBlock.hidden = sorted.length === 0;
  for (const n of sorted.slice(0, 5)) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "type-pill";
    const dot = document.createElement("span");
    dot.className = "type-dot";
    dot.style.background = TYPE_COLORS[n.type] || "#64748b";
    const lbl = document.createElement("span");
    lbl.textContent = `${n.label} (${degree[n.id] || 0})`;
    btn.append(dot, lbl);
    btn.addEventListener("click", () => {
      if (!cy) return;
      const target = cy.getElementById(n.id);
      if (target.length) {
        cy.elements().removeClass("dimmed highlighted");
        target.addClass("highlighted");
        cy.animate({ center: { eles: target }, zoom: 1.25 }, { duration: 300 });
        showNodeInspector(n);
      }
    });
    hubPills.appendChild(btn);
  }

  pathBlock.hidden = graph.nodes.length < 2;
  pathFrom.innerHTML = "";
  pathTo.innerHTML = "";
  pathResult.textContent = "";
  for (const n of sorted) {
    const o1 = document.createElement("option");
    o1.value = n.id;
    o1.textContent = n.label;
    const o2 = o1.cloneNode(true);
    pathFrom.appendChild(o1);
    pathTo.appendChild(o2);
  }
  if (sorted.length >= 2) {
    pathTo.selectedIndex = 1;
  }
}

function renderGraph(graph) {
  currentGraph = graph;
  askHistory = [];
  askMessages.innerHTML = "";
  activeTypeFilter = null;

  graphTitleEl.textContent = graph.title || "Knowledge Graph";
  graphStatsEl.textContent = `${graph.nodes.length} nodes · ${graph.edges.length} edges`;
  barControls.hidden = false;
  emptyOverlay.hidden = true;
  mergeRow.hidden = false;

  if (graph.summary) {
    summaryBody.textContent = graph.summary;
    summaryPill.classList.remove("minimized");
    summaryToggleBtn.textContent = "−";
    summaryPill.hidden = false;
  } else {
    summaryPill.hidden = true;
  }

  renderTypePills(graph);

  const degree = {};
  for (const e of graph.edges) {
    degree[e.source] = (degree[e.source] || 0) + 1;
    degree[e.target] = (degree[e.target] || 0) + 1;
  }
  renderHubsAndPathControls(graph, degree);

  const elements = [
    ...graph.nodes.map((n) => ({
      data: {
        id: n.id,
        label: n.label,
        type: n.type,
        description: n.description,
        color: TYPE_COLORS[n.type] || "#64748b",
        size: Math.min(44, 22 + (degree[n.id] || 0) * 3),
      },
    })),
    ...graph.edges.map((e, i) => ({
      data: {
        id: `e_${i}`,
        source: e.source,
        target: e.target,
        label: e.relation,
      },
    })),
  ];

  if (cy) cy.destroy();
  cy = window.cytoscape({
    container: document.getElementById("cy"),
    elements,
    style: getCyStyles(),
    layout: getLayoutOptions(layoutSelect.value),
  });

  cy.on("tap", "node", (evt) => {
    const data = evt.target.data();
    cy.elements().removeClass("dimmed highlighted");
    evt.target.addClass("highlighted");
    showNodeInspector(data);
  });

  cy.on("tap", (evt) => {
    if (evt.target === cy) {
      cy.elements().removeClass("dimmed highlighted");
    }
  });
}

async function buildGraph() {
  clearError();
  const formData = new FormData();

  if (activeSourceTab === "url") {
    const u = urlInput.value.trim();
    if (!u) return showError("Paste a YouTube, PDF, or webpage URL first.");
    formData.append("url", u);
  } else if (activeSourceTab === "file") {
    if (!selectedFile) return showError("Choose a PDF, TXT, or MD file first.");
    formData.append("file", selectedFile);
  } else {
    const t = textInput.value.trim();
    if (!t) return showError("Paste some text first.");
    formData.append("text", t);
  }

  if (mergeCheckbox.checked && currentGraph) {
    formData.append("existing_graph", JSON.stringify(currentGraph));
  }

  buildBtn.disabled = true;
  buildBtn.textContent = "Building...";
  loadingOverlay.hidden = false;

  try {
    const res = await fetch("/api/build", { method: "POST", body: formData });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Failed to build graph.");
    renderGraph(data.graph);
  } catch (err) {
    showError(err.message || "Could not build knowledge graph.");
  } finally {
    buildBtn.disabled = false;
    buildBtn.textContent = "Build knowledge graph";
    loadingOverlay.hidden = true;
  }
}

async function sendAskQuestion(question) {
  const q = question.trim();
  if (!q || !currentGraph) return;

  const userDiv = document.createElement("div");
  userDiv.className = "ask-msg user";
  userDiv.textContent = q;
  askMessages.appendChild(userDiv);
  askInput.value = "";
  askSendBtn.disabled = true;

  const botDiv = document.createElement("div");
  botDiv.className = "ask-msg assistant";
  botDiv.textContent = "Thinking...";
  askMessages.appendChild(botDiv);
  askMessages.scrollTop = askMessages.scrollHeight;

  try {
    const res = await fetch("/api/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: q, graph: currentGraph, history: askHistory }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Failed to answer.");
    renderMarkdownInto(botDiv, data.answer);
    askHistory.push({ role: "user", content: q });
    askHistory.push({ role: "assistant", content: data.answer });
  } catch (err) {
    botDiv.textContent = err.message;
  } finally {
    askSendBtn.disabled = false;
    askMessages.scrollTop = askMessages.scrollHeight;
  }
}

tabUrl.addEventListener("click", () => switchSourceTab("url"));
tabFile.addEventListener("click", () => switchSourceTab("file"));
tabText.addEventListener("click", () => switchSourceTab("text"));

browseBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  fileInput.click();
});
dropzone.addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", () => {
  if (fileInput.files?.[0]) {
    selectedFile = fileInput.files[0];
    fileLabel.textContent = selectedFile.name;
  }
});
dropzone.addEventListener("dragover", (e) => {
  e.preventDefault();
  dropzone.classList.add("drag-over");
});
dropzone.addEventListener("dragleave", () => dropzone.classList.remove("drag-over"));
dropzone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropzone.classList.remove("drag-over");
  if (e.dataTransfer.files?.[0]) {
    selectedFile = e.dataTransfer.files[0];
    fileLabel.textContent = selectedFile.name;
  }
});

buildBtn.addEventListener("click", buildGraph);

toggleRailBtn.addEventListener("click", () => {
  const collapsed = shell.classList.toggle("rail-collapsed");
  toggleRailBtn.textContent = collapsed ? "Show sources" : "Hide sources";
  if (cy) setTimeout(() => cy.resize(), 50);
});

layoutSelect.addEventListener("change", () => {
  if (cy) cy.layout(getLayoutOptions(layoutSelect.value)).run();
});
zoomInBtn.addEventListener("click", () => cy && cy.zoom({ level: cy.zoom() * 1.25, renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } }));
zoomOutBtn.addEventListener("click", () => cy && cy.zoom({ level: cy.zoom() * 0.8, renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } }));
fitBtn.addEventListener("click", () => cy && cy.fit(null, 40));
nodeSearch.addEventListener("input", applyGraphFilter);

themeToggleBtn.addEventListener("click", () => {
  applyTheme(currentTheme === "light" ? "dark" : "light");
});

exportPngBtn.addEventListener("click", () => {
  if (!cy) return;
  const a = document.createElement("a");
  a.href = cy.png({ bg: currentTheme === "light" ? "#f6f8fc" : "#010102", full: true, scale: 2 });
  a.download = "knowledge-graph.png";
  a.click();
});

exportMdBtn.addEventListener("click", () => {
  if (!currentGraph) return;
  const lines = [`# ${currentGraph.title || "Knowledge Graph"}`, "", currentGraph.summary || "", "", "## Entities"];
  for (const n of currentGraph.nodes) {
    lines.push(`- **${n.label}** (${n.type}): ${n.description || "—"}`);
  }
  lines.push("", "## Relationships");
  const nodeMap = new Map(currentGraph.nodes.map((n) => [n.id, n.label]));
  for (const e of currentGraph.edges) {
    lines.push(`- ${nodeMap.get(e.source) || e.source} —\`${e.relation}\`→ ${nodeMap.get(e.target) || e.target}`);
  }
  lines.push("", "## Mermaid Diagram", "```mermaid", "flowchart LR");
  for (const e of currentGraph.edges) {
    const sLbl = (nodeMap.get(e.source) || e.source).replace(/"/g, "'");
    const tLbl = (nodeMap.get(e.target) || e.target).replace(/"/g, "'");
    lines.push(`  ${e.source}["${sLbl}"] -->|${e.relation}| ${e.target}["${tLbl}"]`);
  }
  lines.push("```");
  const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "knowledge-graph.md";
  a.click();
});

findPathBtn.addEventListener("click", () => {
  if (!cy) return;
  const fromId = pathFrom.value;
  const toId = pathTo.value;
  if (!fromId || !toId || fromId === toId) {
    pathResult.textContent = "Pick two different nodes.";
    return;
  }
  const dijkstra = cy.elements().dijkstra(`#${fromId}`, () => 1, false);
  const path = dijkstra.pathTo(cy.getElementById(toId));
  if (!path || path.length === 0 || dijkstra.distanceTo(cy.getElementById(toId)) === Infinity) {
    pathResult.textContent = "No connecting path found between those nodes.";
    return;
  }
  cy.elements().removeClass("dimmed highlighted").addClass("dimmed");
  path.removeClass("dimmed").addClass("highlighted");
  cy.fit(path, 70);
  const steps = path.nodes().map((n) => n.data("label")).join(" → ");
  pathResult.textContent = `Path: ${steps}`;
});

resetViewBtn.addEventListener("click", () => {
  if (!cy) return;
  activeTypeFilter = null;
  nodeSearch.value = "";
  pathResult.textContent = "";
  renderTypePills(currentGraph);
  cy.elements().removeClass("dimmed highlighted");
  cy.fit(null, 50);
});

focusNodeBtn.addEventListener("click", () => {
  if (!cy || !selectedNodeId) return;
  const node = cy.getElementById(selectedNodeId);
  if (!node.length) return;
  const hood = node.closedNeighborhood();
  cy.elements().removeClass("dimmed highlighted").addClass("dimmed");
  hood.removeClass("dimmed");
  node.addClass("highlighted");
  cy.fit(hood, 70);
});

exportJsonBtn.addEventListener("click", () => {
  if (!currentGraph) return;
  const blob = new Blob([JSON.stringify(currentGraph, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "knowledge-graph.json";
  a.click();
});

exportCypherBtn.addEventListener("click", async () => {
  if (!currentGraph) return;
  const res = await fetch("/api/export/cypher", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ graph: currentGraph }),
  });
  const cypher = await res.text();
  const blob = new Blob([cypher], { type: "text/plain" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "knowledge-graph.cypher";
  a.click();
});

toggleAskBtn.addEventListener("click", () => switchInspectorTab("ask"));
inspNodeTab.addEventListener("click", () => switchInspectorTab("node"));
inspAskTab.addEventListener("click", () => switchInspectorTab("ask"));
inspCloseBtn.addEventListener("click", () => {
  inspector.hidden = true;
  if (cy) setTimeout(() => cy.resize(), 50);
});

askAboutNodeBtn.addEventListener("click", () => {
  if (!selectedNodeLabel) return;
  switchInspectorTab("ask");
  sendAskQuestion(`Explain ${selectedNodeLabel} and its connections in this graph.`);
});

askForm.addEventListener("submit", (e) => {
  e.preventDefault();
  sendAskQuestion(askInput.value);
});

askChips.addEventListener("click", (e) => {
  const btn = e.target.closest(".ask-chip");
  if (btn && btn.dataset.q) {
    sendAskQuestion(btn.dataset.q);
  }
});

summaryToggleBtn.addEventListener("click", () => {
  const min = summaryPill.classList.toggle("minimized");
  summaryToggleBtn.textContent = min ? "+" : "−";
});

applyTheme(currentTheme);
loadHealth();
