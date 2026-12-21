const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[A-Z0-9]{1}[Z]{1}[A-Z0-9]{1}$/;

const dropzone = document.getElementById("dropzone");
const fileInput = document.getElementById("file-input");
const browseBtn = document.getElementById("browse-btn");
const openCameraBtn = document.getElementById("open-camera-btn");
const changeBtn = document.getElementById("change-btn");
const extractBtn = document.getElementById("extract-btn");
const clearBtn = document.getElementById("clear-btn");
const inputActions = document.getElementById("input-actions");

const modeUploadBtn = document.getElementById("mode-upload-btn");
const modeCameraBtn = document.getElementById("mode-camera-btn");
const cameraStage = document.getElementById("camera-stage");
const cameraVideo = document.getElementById("camera-video");
const captureBtn = document.getElementById("capture-btn");
const flipCameraBtn = document.getElementById("flip-camera-btn");
const stopCameraBtn = document.getElementById("stop-camera-btn");

const dropzoneEmpty = document.getElementById("dropzone-empty");
const previewWrap = document.getElementById("preview-wrap");
const previewImg = document.getElementById("preview-img");
const fileNameEl = document.getElementById("file-name");
const errorBanner = document.getElementById("error-banner");

const modelBadge = document.getElementById("model-badge");
const modelNameEl = document.getElementById("model-name");

const emptyState = document.getElementById("empty-state");
const loadingState = document.getElementById("loading-state");
const resultState = document.getElementById("result-state");
const outputActions = document.getElementById("output-actions");

const receiptSummary = document.getElementById("receipt-summary");
const itemsHead = document.getElementById("items-head");
const itemsBody = document.getElementById("items-body");
const totalsBlock = document.getElementById("totals-block");
const ledgerView = document.getElementById("ledger-view");
const jsonView = document.getElementById("json-view");

const toggleJsonBtn = document.getElementById("toggle-json-btn");
const copyJsonBtn = document.getElementById("copy-json-btn");
const downloadCsvBtn = document.getElementById("download-csv-btn");

let selectedFile = null;
let currentReceipt = null;
let showingJson = false;
let cameraStream = null;
let facingMode = "environment";

async function loadHealth() {
  try {
    const res = await fetch("/api/health");
    if (!res.ok) throw new Error("Health check failed");
    const data = await res.json();
    modelNameEl.textContent = data.model || "Ready";
    modelBadge.classList.add("ready");
  } catch {
    modelNameEl.textContent = "Server offline";
    modelBadge.classList.add("error");
  }
}

function showError(message) {
  errorBanner.textContent = message;
  errorBanner.hidden = false;
}

function clearError() {
  errorBanner.textContent = "";
  errorBanner.hidden = true;
}

function setSelectedFile(file) {
  clearError();
  if (!file) return;

  const validTypes = ["image/jpeg", "image/png", "image/webp"];
  if (!validTypes.includes(file.type) && !/\.(jpe?g|png|webp)$/i.test(file.name)) {
    showError("Unsupported file type. Choose a JPG, PNG, or WebP image.");
    return;
  }

  selectedFile = file;
  fileNameEl.textContent = file.name;
  previewImg.src = URL.createObjectURL(file);

  dropzoneEmpty.hidden = true;
  previewWrap.hidden = false;
  dropzone.classList.add("has-file");
  extractBtn.disabled = false;
  clearBtn.hidden = false;
}

function resetAll() {
  selectedFile = null;
  currentReceipt = null;
  showingJson = false;
  fileInput.value = "";
  previewImg.removeAttribute("src");

  dropzoneEmpty.hidden = false;
  previewWrap.hidden = true;
  dropzone.classList.remove("has-file");
  extractBtn.disabled = true;
  clearBtn.hidden = true;

  clearError();
  emptyState.hidden = false;
  loadingState.hidden = true;
  resultState.hidden = true;
  outputActions.hidden = true;
  ledgerView.hidden = false;
  jsonView.hidden = true;
  toggleJsonBtn.textContent = "View JSON";
}

function formatMoney(value, currency = "INR") {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "—";
  }
  const symbol = currency === "INR" ? "₹" : `${currency} `;
  return `${symbol}${Number(value).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function isNumericValue(val) {
  return typeof val === "number" && !Number.isNaN(val);
}

function createSummaryField(label, value, { mono = false, badge = null } = {}) {
  const wrap = document.createElement("div");
  wrap.className = "summary-field";

  const labelEl = document.createElement("span");
  labelEl.className = "summary-label";
  labelEl.textContent = label;

  const valEl = document.createElement("div");
  valEl.className = `summary-value${mono ? " mono" : ""}`;
  valEl.textContent = value !== null && value !== undefined && value !== "" ? String(value) : "—";

  if (badge) {
    const badgeEl = document.createElement("span");
    badgeEl.className = "gstin-badge";
    badgeEl.textContent = badge;
    valEl.appendChild(badgeEl);
  }

  wrap.append(labelEl, valEl);
  return wrap;
}

function getDynamicTable(receipt) {
  const currency = receipt.currency || "INR";

  if (Array.isArray(receipt.columns) && receipt.columns.length > 0 && Array.isArray(receipt.rows)) {
    return {
      columns: receipt.columns,
      rows: receipt.rows,
      isLegacyItems: false,
    };
  }

  const items = Array.isArray(receipt.items) ? receipt.items : [];
  if (items.length > 0) {
    return {
      columns: ["Item", "Qty", "Rate", "GST", "Amount"],
      rows: items.map((item) => ({
        Item: item.name || "Unnamed item",
        Qty: item.qty ?? "—",
        Rate: formatMoney(item.unit_price, currency),
        GST: item.gst_rate !== null && item.gst_rate !== undefined ? `${item.gst_rate}%` : "—",
        Amount: formatMoney(item.amount, currency),
      })),
      isLegacyItems: true,
    };
  }

  return { columns: [], rows: [], isLegacyItems: false };
}

function renderReceipt(receipt) {
  currentReceipt = receipt;
  const currency = receipt.currency || "INR";

  receiptSummary.innerHTML = "";
  const gstinClean = receipt.merchant_gstin
    ? String(receipt.merchant_gstin).replace(/\s+/g, "").toUpperCase()
    : null;
  const gstinValid = gstinClean ? GSTIN_REGEX.test(gstinClean) : false;

  if (receipt.document_type) {
    receiptSummary.append(createSummaryField("Type", receipt.document_type));
  }

  receiptSummary.append(
    createSummaryField("Merchant", receipt.merchant_name),
    createSummaryField("Invoice / Ref", receipt.invoice_number, { mono: true }),
    createSummaryField("Date", receipt.date, { mono: true })
  );

  if (gstinClean) {
    receiptSummary.append(
      createSummaryField("GSTIN", gstinClean, {
        mono: true,
        badge: gstinValid ? "Valid" : null,
      })
    );
  }

  if (receipt.payment_method) {
    receiptSummary.append(createSummaryField("Payment", receipt.payment_method));
  }

  if (receipt.details && typeof receipt.details === "object") {
    for (const [key, val] of Object.entries(receipt.details)) {
      if (val === null || val === undefined || val === "") continue;
      receiptSummary.append(createSummaryField(key, val));
    }
  }

  const { columns, rows, isLegacyItems } = getDynamicTable(receipt);
  itemsHead.innerHTML = "";
  itemsBody.innerHTML = "";

  if (columns.length === 0 || rows.length === 0) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.textContent = "No table rows detected on this receipt.";
    td.style.color = "var(--ink-muted)";
    tr.appendChild(td);
    itemsBody.appendChild(tr);
  } else {
    const numericCols = new Set();
    for (const col of columns) {
      const hasNumeric = rows.some((r) => isNumericValue(r[col]));
      if (hasNumeric || (isLegacyItems && ["Qty", "Rate", "GST", "Amount"].includes(col))) {
        numericCols.add(col);
      }
    }

    const headTr = document.createElement("tr");
    for (const col of columns) {
      const th = document.createElement("th");
      th.textContent = col;
      if (numericCols.has(col)) th.className = "num";
      headTr.appendChild(th);
    }
    itemsHead.appendChild(headTr);

    for (const row of rows) {
      const tr = document.createElement("tr");
      for (const col of columns) {
        const td = document.createElement("td");
        const val = row[col];
        if (numericCols.has(col)) td.className = "num";
        if (val === null || val === undefined || val === "") {
          td.textContent = "—";
        } else if (isNumericValue(val) && /amount|price|rate|total|premium|fee|tax|gst/i.test(col) && !isLegacyItems) {
          td.textContent = formatMoney(val, currency);
        } else {
          td.textContent = String(val);
        }
        tr.appendChild(td);
      }
      itemsBody.appendChild(tr);
    }
  }

  totalsBlock.innerHTML = "";
  const taxRows = [
    ["Subtotal", receipt.subtotal],
    ["CGST", receipt.cgst],
    ["SGST", receipt.sgst],
    ["IGST", receipt.igst],
  ];

  for (const [label, val] of taxRows) {
    if (val === null || val === undefined) continue;
    const row = document.createElement("div");
    row.className = "total-row";
    const lbl = document.createElement("span");
    lbl.textContent = label;
    const amt = document.createElement("span");
    amt.className = "amount";
    amt.textContent = formatMoney(val, currency);
    row.append(lbl, amt);
    totalsBlock.appendChild(row);
  }

  const grandRow = document.createElement("div");
  grandRow.className = "total-row grand";
  const grandLbl = document.createElement("span");
  grandLbl.textContent = "Total";
  const grandAmt = document.createElement("span");
  grandAmt.className = "amount";
  grandAmt.textContent = formatMoney(receipt.total, currency);
  grandRow.append(grandLbl, grandAmt);
  totalsBlock.appendChild(grandRow);

  jsonView.textContent = JSON.stringify(receipt, null, 2);

  emptyState.hidden = true;
  loadingState.hidden = true;
  resultState.hidden = false;
  outputActions.hidden = false;
}

async function runExtraction() {
  if (!selectedFile) return;
  clearError();

  extractBtn.disabled = true;
  extractBtn.textContent = "Extracting...";
  emptyState.hidden = true;
  resultState.hidden = true;
  outputActions.hidden = true;
  loadingState.hidden = false;

  try {
    const formData = new FormData();
    formData.append("file", selectedFile);

    const res = await fetch("/api/extract", {
      method: "POST",
      body: formData,
    });
    const payload = await res.json();

    if (!res.ok) {
      throw new Error(payload.detail || "Extraction failed.");
    }

    renderReceipt(payload.receipt);
  } catch (err) {
    loadingState.hidden = true;
    emptyState.hidden = false;
    showError(err.message || "Could not extract receipt. Check server logs.");
  } finally {
    extractBtn.disabled = !selectedFile;
    extractBtn.textContent = "Extract receipt";
  }
}

browseBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  fileInput.click();
});

changeBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  fileInput.click();
});

dropzone.addEventListener("click", () => {
  if (!selectedFile) fileInput.click();
});

dropzone.addEventListener("keydown", (e) => {
  if ((e.key === "Enter" || e.key === " ") && !selectedFile) {
    e.preventDefault();
    fileInput.click();
  }
});

fileInput.addEventListener("change", () => {
  if (fileInput.files && fileInput.files[0]) {
    setSelectedFile(fileInput.files[0]);
  }
});

dropzone.addEventListener("dragover", (e) => {
  e.preventDefault();
  dropzone.classList.add("drag-over");
});

dropzone.addEventListener("dragleave", () => {
  dropzone.classList.remove("drag-over");
});

dropzone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropzone.classList.remove("drag-over");
  if (e.dataTransfer.files && e.dataTransfer.files[0]) {
    setSelectedFile(e.dataTransfer.files[0]);
  }
});

extractBtn.addEventListener("click", runExtraction);
clearBtn.addEventListener("click", resetAll);

toggleJsonBtn.addEventListener("click", () => {
  showingJson = !showingJson;
  ledgerView.hidden = showingJson;
  jsonView.hidden = !showingJson;
  toggleJsonBtn.textContent = showingJson ? "View ledger" : "View JSON";
});

copyJsonBtn.addEventListener("click", async () => {
  if (!currentReceipt) return;
  await navigator.clipboard.writeText(JSON.stringify(currentReceipt, null, 2));
  copyJsonBtn.textContent = "Copied";
  setTimeout(() => {
    copyJsonBtn.textContent = "Copy JSON";
  }, 1500);
});

downloadCsvBtn.addEventListener("click", () => {
  if (!currentReceipt) return;
  const { columns, rows } = getDynamicTable(currentReceipt);
  const cols = columns.length > 0 ? columns : ["Particulars"];
  const dataRows = rows.length > 0 ? rows : [{}];

  const header = ["Type", "Merchant", "GSTIN", "Invoice", "Date", ...cols, "Total"];
  const csvRows = [header];

  for (const r of dataRows) {
    csvRows.push([
      currentReceipt.document_type ?? "",
      currentReceipt.merchant_name ?? "",
      currentReceipt.merchant_gstin ?? "",
      currentReceipt.invoice_number ?? "",
      currentReceipt.date ?? "",
      ...cols.map((c) => r[c] ?? ""),
      currentReceipt.total ?? "",
    ]);
  }

  const csv = csvRows
    .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
    .join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${(currentReceipt.invoice_number || "receipt").replace(/[^a-z0-9_-]/gi, "_")}.csv`;
  a.click();
  URL.revokeObjectURL(url);
});

function stopCamera() {
  if (cameraStream) {
    for (const track of cameraStream.getTracks()) {
      track.stop();
    }
    cameraStream = null;
  }
  cameraVideo.srcObject = null;
}

function setMode(mode) {
  const isCamera = mode === "camera";
  modeUploadBtn.classList.toggle("active", !isCamera);
  modeUploadBtn.setAttribute("aria-selected", String(!isCamera));
  modeCameraBtn.classList.toggle("active", isCamera);
  modeCameraBtn.setAttribute("aria-selected", String(isCamera));

  dropzone.hidden = isCamera;
  inputActions.hidden = isCamera;
  cameraStage.hidden = !isCamera;

  if (!isCamera) {
    stopCamera();
  }
}

async function startCamera() {
  clearError();
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    showError("Camera is not available in this browser or context. Use HTTPS or localhost.");
    return;
  }

  setMode("camera");
  stopCamera();

  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: facingMode },
        width: { ideal: 1920 },
        height: { ideal: 1080 },
      },
      audio: false,
    });
    cameraVideo.srcObject = cameraStream;
  } catch (err) {
    setMode("upload");
    showError(
      err && err.name === "NotAllowedError"
        ? "Camera permission was denied. Allow camera access in your browser and try again."
        : "Could not access camera. Check that a camera is connected and not in use."
    );
  }
}

function captureAndExtract() {
  if (!cameraStream || !cameraVideo.videoWidth) {
    showError("Camera is still starting. Wait a moment and try again.");
    return;
  }

  const canvas = document.createElement("canvas");
  canvas.width = cameraVideo.videoWidth;
  canvas.height = cameraVideo.videoHeight;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(cameraVideo, 0, 0, canvas.width, canvas.height);

  canvas.toBlob(
    (blob) => {
      if (!blob) {
        showError("Could not capture image from camera.");
        return;
      }
      const file = new File([blob], `camera-scan-${Date.now()}.jpg`, { type: "image/jpeg" });
      setMode("upload");
      setSelectedFile(file);
      runExtraction();
    },
    "image/jpeg",
    0.92
  );
}

modeUploadBtn.addEventListener("click", () => setMode("upload"));
modeCameraBtn.addEventListener("click", startCamera);
openCameraBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  startCamera();
});
stopCameraBtn.addEventListener("click", () => setMode("upload"));
flipCameraBtn.addEventListener("click", () => {
  facingMode = facingMode === "environment" ? "user" : "environment";
  startCamera();
});
captureBtn.addEventListener("click", captureAndExtract);

loadHealth();
