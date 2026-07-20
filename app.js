const STORAGE_KEY = "idslog-v1";
const ADMIN_PASSWORD_KEY = "idslog-admin-password";
let adminAuthenticated = false;

const demoData = {
  medications: [
    { id: crypto.randomUUID(), name: "Investigational Medication A", defaultDose: "200 mg", quantity: 12, threshold: 3, updatedAt: new Date().toISOString(), active: true },
    { id: crypto.randomUUID(), name: "Investigational Medication B", defaultDose: "100 mg", quantity: 8, threshold: 2, updatedAt: new Date().toISOString(), active: true },
    { id: crypto.randomUUID(), name: "Investigational Medication C", defaultDose: "50 mg", quantity: 4, threshold: 2, updatedAt: new Date().toISOString(), active: true }
  ],
  records: [],
  supplyLog: [],
  auditLog: []
};

let state = loadState();

const el = id => document.getElementById(id);

function loadState() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) return structuredClone(demoData);
  try {
    const parsed = JSON.parse(saved);
    return {
      medications: (parsed.medications || []).map(m => ({ ...m, active: m.active !== false })),
      records: parsed.records || [],
      supplyLog: parsed.supplyLog || [],
      auditLog: parsed.auditLog || []
    };
  } catch {
    return structuredClone(demoData);
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  renderAll();
}

function formatDate(value) {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(value));
}

function populateMedicationOptions() {
  const activeMeds = state.medications.filter(m => m.active !== false);
  const selectGroups = [
    { select: el("medicationSelect"), meds: activeMeds },
    { select: el("supplyMedication"), meds: activeMeds },
    { select: el("editMedication"), meds: state.medications }
  ];

  selectGroups.forEach(({ select, meds }) => {
    const current = select.value;
    select.innerHTML = "";
    meds
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name))
      .forEach(med => {
        const option = document.createElement("option");
        option.value = med.id;
        option.textContent = med.name + (med.active === false ? " (Archived)" : "");
        select.appendChild(option);
      });
    if ([...select.options].some(o => o.value === current)) select.value = current;
  });
  updateDispensePreview();
}
function renderStats() {
  el("activeMedicationCount").textContent = state.medications.filter(m => m.active !== false).length;
  el("totalRemaining").textContent = state.medications.reduce((sum, med) => sum + Number(med.quantity || 0), 0);
  el("lowStockCount").textContent = state.medications.filter(med => med.quantity <= med.threshold).length;
  el("recordCount").textContent = state.records.length;
}

function getStatus(med) {
  if (med.quantity <= 0) return { text: "Out of Stock", cls: "out" };
  if (med.quantity <= med.threshold) return { text: "Low Stock", cls: "low" };
  return { text: "Available", cls: "good" };
}

function renderInventory() {
  const query = el("inventorySearch").value.trim().toLowerCase();
  const body = el("inventoryTableBody");
  body.innerHTML = "";
  state.medications
    .filter(m => m.active !== false)
    .filter(m => m.name.toLowerCase().includes(query))
    .sort((a, b) => a.name.localeCompare(b.name))
    .forEach(med => {
      const status = getStatus(med);
      const row = document.createElement("tr");
      row.innerHTML = `
        <td><strong>${escapeHtml(med.name)}</strong></td>
        <td>${escapeHtml(med.defaultDose || "—")}</td>
        <td><strong>${med.quantity}</strong></td>
        <td><span class="status ${status.cls}">${status.text}</span></td>
        <td>${formatDate(med.updatedAt)}</td>
      `;
      body.appendChild(row);
    });
}

function renderHistory() {
  const body = el("historyTableBody");
  body.innerHTML = "";
  state.records
    .slice()
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .forEach(record => {
      const med = state.medications.find(m => m.id === record.medicationId);
      const row = document.createElement("tr");
      row.innerHTML = `
        <td>${formatDate(record.date)}</td>
        <td>${escapeHtml(record.medicationName || med?.name || "Unknown")}</td>
        <td>${escapeHtml(record.dose)}</td>
        <td>${record.dispensed}</td>
        <td>${record.remainingAfter}</td>
        <td>${escapeHtml(record.signature)}</td>
        <td>
          <button class="secondary-btn icon-btn" data-edit="${record.id}">Edit</button>
          <button class="danger-btn icon-btn" data-delete="${record.id}">Void</button>
        </td>
      `;
      body.appendChild(row);
    });
}


function renderMedicationManagement() {
  const body = el("medicationManagementBody");
  if (!body) return;
  body.innerHTML = "";

  state.medications
    .slice()
    .sort((a, b) => Number(a.active === false) - Number(b.active === false) || a.name.localeCompare(b.name))
    .forEach(med => {
      const linkedRecords = state.records.some(r => r.medicationId === med.id);
      const linkedSupply = state.supplyLog.some(s => s.medicationId === med.id);
      const canDelete = !linkedRecords && !linkedSupply;
      const row = document.createElement("tr");
      if (med.active === false) row.classList.add("archived-row");
      row.innerHTML = `
        <td><strong>${escapeHtml(med.name)}</strong></td>
        <td>${escapeHtml(med.defaultDose || "—")}</td>
        <td>${med.quantity}</td>
        <td><span class="status ${med.active === false ? "out" : "good"}">${med.active === false ? "Archived" : "Active"}</span></td>
        <td>
          <div class="action-group">
            <button class="secondary-btn icon-btn" data-med-edit="${med.id}">Edit</button>
            <button class="secondary-btn icon-btn" data-med-toggle="${med.id}">
              ${med.active === false ? "Restore" : "Archive"}
            </button>
            <button class="danger-btn icon-btn" data-med-delete="${med.id}" ${canDelete ? "" : "disabled title='Medication has linked records'"}>Delete</button>
          </div>
        </td>
      `;
      body.appendChild(row);
    });
}

function renderAll() {
  populateMedicationOptions();
  renderStats();
  renderInventory();
  renderHistory();
  renderMedicationManagement();
}

function updateDispensePreview() {
  const med = state.medications.find(m => m.id === el("medicationSelect").value);
  const qty = Number(el("quantityInput").value || 0);
  el("currentRemaining").value = med ? med.quantity : "";
  el("remainingPreview").value = med ? med.quantity - qty : "";
  if (med && !el("doseInput").value) el("doseInput").value = med.defaultDose || "";
}

el("medicationSearch").addEventListener("input", event => {
  const query = event.target.value.toLowerCase();
  const match = state.medications.find(m => m.name.toLowerCase().includes(query));
  if (match) {
    el("medicationSelect").value = match.id;
    el("doseInput").value = match.defaultDose || "";
    updateDispensePreview();
  }
});

el("medicationSelect").addEventListener("change", () => {
  const med = state.medications.find(m => m.id === el("medicationSelect").value);
  el("doseInput").value = med?.defaultDose || "";
  updateDispensePreview();
});

el("quantityInput").addEventListener("input", updateDispensePreview);
el("inventorySearch").addEventListener("input", renderInventory);

el("dispenseForm").addEventListener("submit", event => {
  event.preventDefault();
  const med = state.medications.find(m => m.id === el("medicationSelect").value);
  const quantity = Number(el("quantityInput").value);
  if (!med) return alert("Please select a medication.");
  if (!Number.isInteger(quantity) || quantity <= 0) return alert("Enter a valid quantity.");
  if (quantity > med.quantity) return alert("Dispensed quantity cannot exceed the remaining stock.");

  med.quantity -= quantity;
  med.updatedAt = new Date().toISOString();

  const record = {
    id: crypto.randomUUID(),
    medicationId: med.id,
    medicationName: med.name,
    dose: el("doseInput").value.trim(),
    dispensed: quantity,
    remainingAfter: med.quantity,
    signature: el("signatureInput").value.trim(),
    date: new Date().toISOString()
  };

  state.records.push(record);
  state.auditLog.push({
    id: crypto.randomUUID(),
    type: "dispense",
    recordId: record.id,
    timestamp: new Date().toISOString(),
    details: record
  });

  saveState();
  event.target.reset();
  updateDispensePreview();
  alert("Dispensing record saved.");
});

el("clearForm").addEventListener("click", () => {
  el("dispenseForm").reset();
  updateDispensePreview();
});

el("medicationForm").addEventListener("submit", event => {
  event.preventDefault();
  if (!adminAuthenticated) return alert("Administrator login required.");
  const name = el("newMedicationName").value.trim();
  if (state.medications.some(m => m.name.toLowerCase() === name.toLowerCase())) {
    return alert("This medication already exists.");
  }
  const med = {
    id: crypto.randomUUID(),
    name,
    defaultDose: el("newMedicationDose").value.trim(),
    quantity: Number(el("newMedicationQuantity").value),
    threshold: Number(el("newMedicationThreshold").value),
    updatedAt: new Date().toISOString(),
    active: true
  };
  state.medications.push(med);
  state.auditLog.push({ id: crypto.randomUUID(), type: "add_medication", timestamp: new Date().toISOString(), details: med });
  saveState();
  event.target.reset();
  el("newMedicationThreshold").value = 2;
  alert("Medication added.");
});

el("supplyForm").addEventListener("submit", event => {
  event.preventDefault();
  if (!adminAuthenticated) return alert("Administrator login required.");
  const med = state.medications.find(m => m.id === el("supplyMedication").value);
  const quantity = Number(el("supplyQuantity").value);
  if (!med || quantity <= 0) return alert("Enter a valid supply quantity.");

  const before = med.quantity;
  med.quantity += quantity;
  med.updatedAt = new Date().toISOString();

  const supply = {
    id: crypto.randomUUID(),
    medicationId: med.id,
    medicationName: med.name,
    quantityAdded: quantity,
    previousQuantity: before,
    newQuantity: med.quantity,
    batch: el("supplyBatch").value.trim(),
    expiry: el("supplyExpiry").value,
    signature: el("supplySignature").value.trim(),
    date: new Date().toISOString()
  };
  state.supplyLog.push(supply);
  state.auditLog.push({ id: crypto.randomUUID(), type: "add_supply", timestamp: new Date().toISOString(), details: supply });
  saveState();
  event.target.reset();
  alert("Supply added.");
});

el("adminToggle").addEventListener("click", () => {
  if (adminAuthenticated) {
    el("adminPanel").classList.toggle("hidden");
    if (!el("adminPanel").classList.contains("hidden")) {
      el("adminPanel").scrollIntoView({ behavior: "smooth", block: "start" });
    }
    return;
  }

  const hasPassword = Boolean(localStorage.getItem(ADMIN_PASSWORD_KEY));
  el("adminLoginTitle").textContent = hasPassword ? "Administrator Login" : "Create Administrator Password";
  el("adminLoginHelp").textContent = hasPassword
    ? "Enter the administrator password to manage medications and records."
    : "First-time setup: create a local administrator password for this browser.";
  el("confirmPasswordLabel").classList.toggle("hidden", hasPassword);
  el("adminPasswordInput").value = "";
  el("adminPasswordConfirm").value = "";
  el("adminLoginDialog").showModal();
});

el("cancelAdminLogin").addEventListener("click", () => el("adminLoginDialog").close());

el("adminLoginForm").addEventListener("submit", event => {
  event.preventDefault();
  const entered = el("adminPasswordInput").value;
  const stored = localStorage.getItem(ADMIN_PASSWORD_KEY);

  if (!stored) {
    const confirmPassword = el("adminPasswordConfirm").value;
    if (entered.length < 6) return alert("Password must contain at least 6 characters.");
    if (entered !== confirmPassword) return alert("Passwords do not match.");
    localStorage.setItem(ADMIN_PASSWORD_KEY, entered);
  } else if (entered !== stored) {
    return alert("Incorrect administrator password.");
  }

  adminAuthenticated = true;
  el("adminLoginDialog").close();
  el("adminPanel").classList.remove("hidden");
  el("adminPanel").scrollIntoView({ behavior: "smooth", block: "start" });
});


el("medicationManagementBody").addEventListener("click", event => {
  if (!adminAuthenticated) return alert("Administrator login required.");

  const editId = event.target.dataset.medEdit;
  const toggleId = event.target.dataset.medToggle;
  const deleteId = event.target.dataset.medDelete;

  if (editId) openMedicationEdit(editId);
  if (toggleId) toggleMedicationArchive(toggleId);
  if (deleteId) deleteMedication(deleteId);
});

function openMedicationEdit(medicationId) {
  const med = state.medications.find(m => m.id === medicationId);
  if (!med) return;
  el("editMedicationId").value = med.id;
  el("editMedicationName").value = med.name;
  el("editMedicationDefaultDose").value = med.defaultDose || "";
  el("editMedicationThreshold").value = med.threshold ?? 0;
  el("editMedicationSignature").value = "";
  el("editMedicationReason").value = "";
  el("editMedicationDialog").showModal();
}

el("cancelMedicationEdit").addEventListener("click", () => el("editMedicationDialog").close());

el("editMedicationForm").addEventListener("submit", event => {
  event.preventDefault();
  if (!adminAuthenticated) return alert("Administrator login required.");

  const med = state.medications.find(m => m.id === el("editMedicationId").value);
  if (!med) return;

  const newName = el("editMedicationName").value.trim();
  const duplicate = state.medications.some(m => m.id !== med.id && m.name.toLowerCase() === newName.toLowerCase());
  if (duplicate) return alert("Another medication already uses this name.");

  const before = structuredClone(med);
  med.name = newName;
  med.defaultDose = el("editMedicationDefaultDose").value.trim();
  med.threshold = Number(el("editMedicationThreshold").value);
  med.updatedAt = new Date().toISOString();

  // Update the visible medication name in linked records while preserving the audit trail.
  state.records.forEach(record => {
    if (record.medicationId === med.id) record.medicationName = med.name;
  });
  state.supplyLog.forEach(supply => {
    if (supply.medicationId === med.id) supply.medicationName = med.name;
  });

  state.auditLog.push({
    id: crypto.randomUUID(),
    type: "edit_medication",
    medicationId: med.id,
    timestamp: new Date().toISOString(),
    changedBy: el("editMedicationSignature").value.trim(),
    reason: el("editMedicationReason").value.trim(),
    before,
    after: structuredClone(med)
  });

  saveState();
  el("editMedicationDialog").close();
  alert("Medication updated.");
});

function toggleMedicationArchive(medicationId) {
  const med = state.medications.find(m => m.id === medicationId);
  if (!med) return;
  const action = med.active === false ? "restore" : "archive";
  const reason = prompt(`Enter the reason to ${action} this medication:`);
  if (!reason) return;

  med.active = med.active === false;
  med.updatedAt = new Date().toISOString();
  state.auditLog.push({
    id: crypto.randomUUID(),
    type: med.active ? "restore_medication" : "archive_medication",
    medicationId: med.id,
    timestamp: new Date().toISOString(),
    reason,
    details: { name: med.name }
  });
  saveState();
}

function deleteMedication(medicationId) {
  const med = state.medications.find(m => m.id === medicationId);
  if (!med) return;

  const linkedRecords = state.records.some(r => r.medicationId === med.id);
  const linkedSupply = state.supplyLog.some(s => s.medicationId === med.id);
  if (linkedRecords || linkedSupply) {
    return alert("This medication cannot be deleted because it has linked dispensing or supply records. Archive it instead.");
  }

  if (!confirm(`Permanently delete "${med.name}"?`)) return;
  const reason = prompt("Enter the reason for deletion:");
  if (!reason) return;

  state.medications = state.medications.filter(m => m.id !== medicationId);
  state.auditLog.push({
    id: crypto.randomUUID(),
    type: "delete_medication",
    medicationId,
    timestamp: new Date().toISOString(),
    reason,
    details: med
  });
  saveState();
}

el("historyTableBody").addEventListener("click", event => {
  const editId = event.target.dataset.edit;
  const deleteId = event.target.dataset.delete;
  if (editId) openEditDialog(editId);
  if (deleteId) voidRecord(deleteId);
});

function openEditDialog(recordId) {
  if (!adminAuthenticated) return alert("Administrator login required.");
  const record = state.records.find(r => r.id === recordId);
  if (!record) return;
  el("editRecordId").value = record.id;
  el("editMedication").value = record.medicationId;
  el("editDose").value = record.dose;
  el("editQuantity").value = record.dispensed;
  el("editSignature").value = record.signature;
  el("editReason").value = "";
  el("editDialog").showModal();
}

el("cancelEdit").addEventListener("click", () => el("editDialog").close());

el("editRecordForm").addEventListener("submit", event => {
  event.preventDefault();
  const record = state.records.find(r => r.id === el("editRecordId").value);
  const newMed = state.medications.find(m => m.id === el("editMedication").value);
  if (!record || !newMed) return;

  const oldMed = state.medications.find(m => m.id === record.medicationId);
  const newQty = Number(el("editQuantity").value);
  if (!Number.isInteger(newQty) || newQty <= 0) return alert("Enter a valid quantity.");

  if (oldMed) oldMed.quantity += record.dispensed;
  if (newQty > newMed.quantity) {
    if (oldMed) oldMed.quantity -= record.dispensed;
    return alert("Corrected quantity exceeds available stock.");
  }
  newMed.quantity -= newQty;
  const before = structuredClone(record);

  record.medicationId = newMed.id;
  record.medicationName = newMed.name;
  record.dose = el("editDose").value.trim();
  record.dispensed = newQty;
  record.remainingAfter = newMed.quantity;
  record.signature = el("editSignature").value.trim();
  record.correctedAt = new Date().toISOString();
  record.correctionReason = el("editReason").value.trim();

  state.auditLog.push({
    id: crypto.randomUUID(),
    type: "edit_record",
    recordId: record.id,
    timestamp: new Date().toISOString(),
    reason: record.correctionReason,
    before,
    after: structuredClone(record)
  });

  saveState();
  el("editDialog").close();
  alert("Record corrected and audit trail saved.");
});

function voidRecord(recordId) {
  if (!adminAuthenticated) return alert("Administrator login required.");
  const record = state.records.find(r => r.id === recordId);
  if (!record) return;
  const reason = prompt("Enter the reason for voiding this record:");
  if (!reason) return;

  const med = state.medications.find(m => m.id === record.medicationId);
  if (med) {
    med.quantity += record.dispensed;
    med.updatedAt = new Date().toISOString();
  }

  state.records = state.records.filter(r => r.id !== recordId);
  state.auditLog.push({
    id: crypto.randomUUID(),
    type: "void_record",
    recordId,
    timestamp: new Date().toISOString(),
    reason,
    details: record
  });
  saveState();
}

el("exportCsv").addEventListener("click", () => {
  const rows = [
    ["Date", "Medication", "Dose", "Dispensed Quantity", "Remaining Quantity", "Pharmacist"],
    ...state.records.map(r => [
      formatDate(r.date),
      r.medicationName,
      r.dose,
      r.dispensed,
      r.remainingAfter,
      r.signature
    ])
  ];
  const csv = rows.map(row => row.map(value => `"${String(value).replaceAll('"', '""')}"`).join(",")).join("\n");
  downloadFile("IDSLog_Dispensing_Report.csv", csv, "text/csv");
});

el("printReport").addEventListener("click", () => window.print());

el("backupData").addEventListener("click", () => {
  downloadFile(`IDSLog_Backup_${new Date().toISOString().slice(0,10)}.json`, JSON.stringify(state, null, 2), "application/json");
});

el("restoreData").addEventListener("change", async event => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    const restored = JSON.parse(await file.text());
    if (!Array.isArray(restored.medications) || !Array.isArray(restored.records)) throw new Error();
    state = restored;
    saveState();
    alert("Backup restored successfully.");
  } catch {
    alert("Invalid backup file.");
  }
});

el("resetDemo").addEventListener("click", () => {
  if (!confirm("Reset all local data and restore demo medications?")) return;
  state = structuredClone(demoData);
  saveState();
});

function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("service-worker.js");
}

renderAll();
