/* =========================
   AI Study Planner (Vanilla JS)
   Drag & Drop + Auto Balance + Export PNG/PDF + Dark Mode + Weekly View + LocalStorage
========================= */

const STORAGE_KEY = "ai_study_planner_v1";

const DAYS_7 = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
const DAYS_5 = ["Mon","Tue","Wed","Thu","Fri"];

const els = {
  subjectsList: document.getElementById("subjectsList"),
  subjectForm: document.getElementById("subjectForm"),
  subjectName: document.getElementById("subjectName"),
  subjectColor: document.getElementById("subjectColor"),
  subjectHours: document.getElementById("subjectHours"),

  timetable: document.getElementById("timetable"),
  legend: document.getElementById("legend"),

  startTime: document.getElementById("startTime"),
  endTime: document.getElementById("endTime"),
  slotLength: document.getElementById("slotLength"),
  dailyCap: document.getElementById("dailyCap"),

  toggleWeekBtn: document.getElementById("toggleWeekBtn"),
  darkModeBtn: document.getElementById("darkModeBtn"),
  autoBalanceBtn: document.getElementById("autoBalanceBtn"),
  clearBtn: document.getElementById("clearBtn"),

  exportPngBtn: document.getElementById("exportPngBtn"),
  exportPdfBtn: document.getElementById("exportPdfBtn"),
  exportArea: document.getElementById("timetableExportArea"),

  statFilled: document.getElementById("statFilled"),
  statTotal: document.getElementById("statTotal"),
};

let state = {
  theme: "dark", // "dark" | "light"
  weekMode: "7", // "5" | "7"
  settings: {
    startTime: "08:00",
    endTime: "18:00",
    slotLength: 60,
    dailyCap: 6,
  },
  subjects: [
    { id: uid(), name: "CSE 116 • DSA", color: "#7c3aed", hours: 5 },
    { id: uid(), name: "Linear Algebra", color: "#22c55e", hours: 4 },
    { id: uid(), name: "ELI 105 • Writing", color: "#06b6d4", hours: 3 },
  ],
  // schedule slots: key = `${dayIndex}_${slotIndex}` -> subjectId
  schedule: {}
};

init();

function init(){
  loadState();
  applyTheme();
  applySettingsUI();
  renderSubjects();
  buildTimetable();
  renderLegend();
  updateStats();

  els.subjectForm.addEventListener("submit", onAddSubject);
  els.darkModeBtn.addEventListener("click", toggleTheme);
  els.toggleWeekBtn.addEventListener("click", toggleWeekMode);
  els.autoBalanceBtn.addEventListener("click", autoBalance);
  els.clearBtn.addEventListener("click", clearSchedule);

  els.startTime.addEventListener("change", onSettingsChange);
  els.endTime.addEventListener("change", onSettingsChange);
  els.slotLength.addEventListener("change", onSettingsChange);
  els.dailyCap.addEventListener("change", onSettingsChange);

  els.exportPngBtn.addEventListener("click", exportPNG);
  els.exportPdfBtn.addEventListener("click", exportPDF);
}

/* ---------- Subjects ---------- */

function onAddSubject(e){
  e.preventDefault();
  const name = els.subjectName.value.trim();
  const color = els.subjectColor.value;
  const hours = clamp(parseInt(els.subjectHours.value || "1", 10), 1, 20);

  if(!name) return;

  state.subjects.push({ id: uid(), name, color, hours });
  els.subjectName.value = "";
  els.subjectHours.value = "4";
  saveState();
  renderSubjects();
  renderLegend();
}

function renderSubjects(){
  els.subjectsList.innerHTML = "";

  state.subjects.forEach(sub => {
    const item = document.createElement("div");
    item.className = "subject";
    item.draggable = true;
    item.dataset.subjectId = sub.id;

    item.addEventListener("dragstart", (ev) => {
      ev.dataTransfer.setData("text/subjectId", sub.id);
      ev.dataTransfer.effectAllowed = "copy";
    });

    item.innerHTML = `
      <div class="subject-left">
        <div class="badge" style="background:${sub.color}"></div>
        <div style="min-width:0">
          <div class="subject-name" title="${escapeHtml(sub.name)}">${escapeHtml(sub.name)}</div>
          <div class="subject-meta">${sub.hours} hrs/week</div>
        </div>
      </div>

      <div class="subject-actions">
        <button class="pill" data-action="edit" title="Edit hours">⏱</button>
        <button class="pill" data-action="del" title="Remove">✕</button>
      </div>
    `;

    item.querySelector('[data-action="del"]').addEventListener("click", () => {
      // remove subject + any scheduled slots using it
      state.subjects = state.subjects.filter(s => s.id !== sub.id);
      for (const key of Object.keys(state.schedule)) {
        if (state.schedule[key] === sub.id) delete state.schedule[key];
      }
      saveState();
      renderSubjects();
      renderLegend();
      buildTimetable();
      updateStats();
    });

    item.querySelector('[data-action="edit"]').addEventListener("click", () => {
      const next = prompt(`Set hours per week for: ${sub.name}`, String(sub.hours));
      if (next === null) return;
      const val = clamp(parseInt(next, 10), 1, 20);
      sub.hours = Number.isFinite(val) ? val : sub.hours;
      saveState();
      renderSubjects();
      renderLegend();
    });

    els.subjectsList.appendChild(item);
  });
}



function buildTimetable(){
  const days = getDays();
  const slots = buildSlots(state.settings.startTime, state.settings.endTime, state.settings.slotLength);

 
  const cols = 1 + days.length;
  const rows = 1 + slots.length;

  const grid = document.createElement("div");
  grid.className = "grid";
  grid.style.gridTemplateColumns = `160px repeat(${days.length}, minmax(140px, 1fr))`;
  grid.style.gridTemplateRows = `46px repeat(${slots.length}, 70px)`;

 
  grid.appendChild(makeCell("Time", "cell header-cell time-cell"));
  days.forEach(d => grid.appendChild(makeCell(d, "cell header-cell")));

 
  slots.forEach((t, slotIndex) => {
    grid.appendChild(makeCell(t.label, "cell time-cell"));

    days.forEach((d, dayIndex) => {
      const cell = document.createElement("div");
      cell.className = "cell";
      const key = `${dayIndex}_${slotIndex}`;

      const slot = document.createElement("div");
      slot.className = "slot";
      slot.dataset.key = key;
      slot.dataset.dayIndex = String(dayIndex);
      slot.dataset.slotIndex = String(slotIndex);

      slot.addEventListener("click", () => {
        if (state.schedule[key]) {
          delete state.schedule[key];
          saveState();
          buildTimetable();
          updateStats();
        }
      });

      // drag events
      slot.addEventListener("dragover", (ev) => {
        ev.preventDefault();
        slot.classList.add("drag-over");
        ev.dataTransfer.dropEffect = "copy";
      });
      slot.addEventListener("dragleave", () => slot.classList.remove("drag-over"));
      slot.addEventListener("drop", (ev) => {
        ev.preventDefault();
        slot.classList.remove("drag-over");
        const subjectId = ev.dataTransfer.getData("text/subjectId");
        if (!subjectId) return;

        // assign
        state.schedule[key] = subjectId;
        saveState();
        buildTimetable();
        updateStats();
      });

      // fill if scheduled
      const subjectId = state.schedule[key];
      if (subjectId) {
        const sub = state.subjects.find(s => s.id === subjectId);
        if (sub) {
          slot.style.background = hexToRgba(sub.color, 0.18);
          slot.style.border = `1px solid ${hexToRgba(sub.color, 0.35)}`;

          slot.innerHTML = `
            <div class="slot-title">${escapeHtml(sub.name)}</div>
            <div class="slot-tag" style="border-color:${hexToRgba(sub.color, 0.35)}">${t.range}</div>
          `;
        } else {
          // subject removed but schedule still had it
          delete state.schedule[key];
        }
      } else {
        slot.innerHTML = `
          <div class="slot-title muted">Drop here</div>
          <div class="slot-tag">${t.range}</div>
        `;
      }

      cell.appendChild(slot);
      grid.appendChild(cell);
    });
  });

  els.timetable.innerHTML = "";
  els.timetable.appendChild(grid);

  // update totals
  els.statTotal.textContent = String(days.length * slots.length);
}

function makeCell(text, cls){
  const div = document.createElement("div");
  div.className = cls || "cell";
  div.textContent = text;
  return div;
}


function autoBalance(){
  const days = getDays();
  const slots = buildSlots(state.settings.startTime, state.settings.endTime, state.settings.slotLength);
  const dailyCap = Number(state.settings.dailyCap);

  // Clear existing schedule (auto-balance creates fresh plan)
  state.schedule = {};

  // Prepare counters per day
  const filledPerDay = new Array(days.length).fill(0);

  // Total slots/day available
  const slotsPerDay = slots.length;
  const maxFillPerDay = Math.min(dailyCap, slotsPerDay);

  // Build a list of all slot positions by day with slotIndex
  // We'll pick times in a "nice" pattern: earlier slots first, then mid, then later
  const slotOrder = buildNiceSlotOrder(slots.length);

  // Create a queue of "subject units"
  // hours/week -> convert to number of slots based on slot length
  const units = [];
  for (const sub of state.subjects) {
    const slotsNeeded = hoursToSlots(sub.hours, state.settings.slotLength);
    for (let i = 0; i < slotsNeeded; i++) units.push(sub.id);
  }

  // If no units, stop
  if (units.length === 0) return;

  // Sort units by subject frequency (bigger first) so heavy subjects get spread early
  // We'll keep it stable with a weighted shuffle-like ordering
  const freq = countFreq(units);
  const subjectsSorted = [...state.subjects]
    .sort((a,b) => (freq[b.id] || 0) - (freq[a.id] || 0))
    .map(s => s.id);

  // Rebuild units in round robin by subject id
  const rrUnits = [];
  const remaining = {};
  subjectsSorted.forEach(id => remaining[id] = freq[id] || 0);

  while (true) {
    let pushed = false;
    for (const id of subjectsSorted) {
      if ((remaining[id] || 0) > 0) {
        rrUnits.push(id);
        remaining[id]--;
        pushed = true;
      }
    }
    if (!pushed) break;
  }

  // Placement: for each unit, choose a day with least filled; then choose next best slot
  for (const subjectId of rrUnits) {
    const dayIndex = pickLeastFilledDay(filledPerDay, maxFillPerDay);
    if (dayIndex === -1) break; // no space

    // find first empty slot for that day in our preferred order
    let placed = false;
    for (const slotIndex of slotOrder) {
      const key = `${dayIndex}_${slotIndex}`;
      if (!state.schedule[key]) {
        state.schedule[key] = subjectId;
        filledPerDay[dayIndex]++;
        placed = true;
        break;
      }
    }

    // if cannot place in that day, try other days
    if (!placed) {
      const dayCandidates = [...filledPerDay.keys()].sort((a,b) => filledPerDay[a] - filledPerDay[b]);
      for (const d of dayCandidates) {
        if (filledPerDay[d] >= maxFillPerDay) continue;
        for (const slotIndex of slotOrder) {
          const key = `${d}_${slotIndex}`;
          if (!state.schedule[key]) {
            state.schedule[key] = subjectId;
            filledPerDay[d]++;
            placed = true;
            break;
          }
        }
        if (placed) break;
      }
    }

    if (!placed) break;
  }

  saveState();
  buildTimetable();
  updateStats();
}



function renderLegend(){
  els.legend.innerHTML = "";
  state.subjects.forEach(sub => {
    const item = document.createElement("div");
    item.className = "legend-item";
    item.innerHTML = `
      <span class="legend-dot" style="background:${sub.color}"></span>
      <span>${escapeHtml(sub.name)}</span>
    `;
    els.legend.appendChild(item);
  });
}

function updateStats(){
  const filled = Object.keys(state.schedule).length;
  els.statFilled.textContent = String(filled);
}



function onSettingsChange(){
  state.settings.startTime = els.startTime.value;
  state.settings.endTime = els.endTime.value;
  state.settings.slotLength = Number(els.slotLength.value);
  state.settings.dailyCap = Number(els.dailyCap.value);

  saveState();
  buildTimetable();
  updateStats();
}

function applySettingsUI(){
  els.startTime.value = state.settings.startTime;
  els.endTime.value = state.settings.endTime;
  els.slotLength.value = String(state.settings.slotLength);
  els.dailyCap.value = String(state.settings.dailyCap);
}

function toggleTheme(){
  state.theme = (state.theme === "dark") ? "light" : "dark";
  applyTheme();
  saveState();
}

function applyTheme(){
  const isLight = state.theme === "light";
  document.body.classList.toggle("light", isLight);
  els.darkModeBtn.innerHTML = isLight ? `<span class="icon">☀️</span> Light` : `<span class="icon">🌙</span> Dark`;
}

function toggleWeekMode(){
  state.weekMode = (state.weekMode === "7") ? "5" : "7";
  els.toggleWeekBtn.innerHTML = state.weekMode === "7"
    ? `<span class="icon">📅</span> Weekly`
    : `<span class="icon">🗓️</span> Weekdays`;

  
  const dayCount = getDays().length;
  for (const key of Object.keys(state.schedule)) {
    const [d] = key.split("_").map(Number);
    if (d >= dayCount) delete state.schedule[key];
  }

  saveState();
  buildTimetable();
  updateStats();
}

function clearSchedule(){
  if (!confirm("Clear the whole timetable?")) return;
  state.schedule = {};
  saveState();
  buildTimetable();
  updateStats();
}



async function exportPNG(){
  const node = els.exportArea;
  const canvas = await html2canvas(node, {
    scale: 2,
    backgroundColor: null,
    useCORS: true
  });
  const dataURL = canvas.toDataURL("image/png");
  download(dataURL, "study-planner.png");
}

async function exportPDF(){
  const { jsPDF } = window.jspdf;
  const node = els.exportArea;
  const canvas = await html2canvas(node, {
    scale: 2,
    backgroundColor: null,
    useCORS: true
  });

  const imgData = canvas.toDataURL("image/png");
  const pdf = new jsPDF("landscape", "pt", "a4");

  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();

  // Keep aspect ratio
  const imgW = pageW;
  const imgH = (canvas.height * imgW) / canvas.width;

  const y = Math.max((pageH - imgH) / 2, 20);
  pdf.addImage(imgData, "PNG", 0, y, imgW, imgH);
  pdf.save("study-planner.pdf");
}



function getDays(){
  return state.weekMode === "7" ? DAYS_7 : DAYS_5;
}

function uid(){
  return Math.random().toString(36).slice(2, 10) + "_" + Date.now().toString(36);
}

function clamp(n, min, max){
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function escapeHtml(str){
  return String(str)
    .replaceAll("&","&amp;")
    .replaceAll("<","&lt;")
    .replaceAll(">","&gt;")
    .replaceAll('"',"&quot;")
    .replaceAll("'","&#039;");
}

function hexToRgba(hex, alpha){
  const h = hex.replace("#","");
  const bigint = parseInt(h.length === 3 ? h.split("").map(c=>c+c).join("") : h, 16);
  const r = (bigint >> 16) & 255;
  const g = (bigint >> 8) & 255;
  const b = bigint & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

function timeToMinutes(t){
  const [hh, mm] = t.split(":").map(Number);
  return hh*60 + mm;
}

function minutesToTime(m){
  const hh = Math.floor(m/60);
  const mm = m%60;
  return `${String(hh).padStart(2,"0")}:${String(mm).padStart(2,"0")}`;
}

function buildSlots(start, end, step){
  const s = timeToMinutes(start);
  const e = timeToMinutes(end);
  const slots = [];
  for (let t = s; t + step <= e; t += step){
    const from = minutesToTime(t);
    const to = minutesToTime(t + step);
    slots.push({
      label: from,
      range: `${from}–${to}`,
    });
  }
  return slots;
}

function hoursToSlots(hours, slotLengthMinutes){
  // 1 slot = slotLength minutes
  // hours -> minutes -> slots
  const minutes = hours * 60;
  return Math.max(1, Math.round(minutes / slotLengthMinutes));
}

function countFreq(arr){
  const m = {};
  for (const x of arr) m[x] = (m[x] || 0) + 1;
  return m;
}

function pickLeastFilledDay(filledPerDay, cap){
  let best = -1;
  let bestVal = Infinity;
  for (let i = 0; i < filledPerDay.length; i++){
    if (filledPerDay[i] >= cap) continue;
    if (filledPerDay[i] < bestVal){
      bestVal = filledPerDay[i];
      best = i;
    }
  }
  return best;
}

function buildNiceSlotOrder(n){

  const evens = [];
  const odds = [];
  for (let i = 0; i < n; i++){
    (i % 2 === 0 ? evens : odds).push(i);
  }
  return [...evens, ...odds];
}

function download(dataUrl, filename){
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}




function saveState(){
  const payload = JSON.stringify(state);
  localStorage.setItem(STORAGE_KEY, payload);
}

function loadState(){
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return;

  try {
    const parsed = JSON.parse(raw);

    // minimal validation
    if (parsed && typeof parsed === "object") {
      state = {
        ...state,
        ...parsed,
        settings: { ...state.settings, ...(parsed.settings || {}) },
        subjects: Array.isArray(parsed.subjects) ? parsed.subjects : state.subjects,
        schedule: parsed.schedule && typeof parsed.schedule === "object" ? parsed.schedule : {}
      };
    }
  } catch (e) {
  
  }


  els.toggleWeekBtn.innerHTML = state.weekMode === "7"
    ? `<span class="icon">📅</span> Weekly`
    : `<span class="icon">🗓️</span> Weekdays`;
}
