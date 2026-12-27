import {
  auth,
  db,
  googleProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  addDoc,
  writeBatch,
  query,
  orderBy,
  onSnapshot,
  serverTimestamp
} from "./firebase.js";
import {
  CURRICULUM_GUIDELINES,
  DEFAULT_AREAS,
  CURRICULUM_PROGRAMS
} from "./curriculum.js";

const DAY_MS = 24 * 60 * 60 * 1000;

const XP_AREA_KEYS = new Set([
  "risale-i nur mütalaası",
  "mütalaa verme",
  "ezber çalışması",
  "kitap okuma",
  "şehadetname"
]);

const RECURRING_AREA_KEYS = new Set([
  "ezber çalışması",
  "kitap okuma",
  "risale-i nur mütalaası",
  "mütalaa verme"
]);

const STATIC_CURRICULUM_AREAS = new Map([
  ["risale-i nur mütalaası", { name: "Risale-i Nur mütalaası", feedAmount: 3, feedPeriodDays: 1, defaultIntervalDays: 30 }],
  ["ezber çalışması", { name: "Ezber çalışması", feedAmount: 21, feedPeriodDays: 7, defaultIntervalDays: 7 }],
  ["mütalaa verme", { name: "Mütalaa verme", feedAmount: 21, feedPeriodDays: 7, defaultIntervalDays: 30 }],
  ["kitap okuma", { name: "Kitap okuma", feedAmount: 21, feedPeriodDays: 7, defaultIntervalDays: 30 }],
  ["yazı çalışması", { name: "Yazı çalışması", feedAmount: 3, feedPeriodDays: 1, defaultIntervalDays: 30 }],
  ["kur'an okuma", { name: "Kur'an okuma", feedAmount: 3, feedPeriodDays: 1, defaultIntervalDays: 30 }],
  ["kur'ân-ı kerim", { name: "Kur'an okuma", feedAmount: 3, feedPeriodDays: 1, defaultIntervalDays: 30 }],
  ["kuran okuma", { name: "Kur'an okuma", feedAmount: 3, feedPeriodDays: 1, defaultIntervalDays: 30 }],
  ["okunacak kitaplar", { name: "Kitap okuma", feedAmount: 21, feedPeriodDays: 7, defaultIntervalDays: 30 }],
  ["mütalaa verme çalışması", { name: "Mütalaa verme", feedAmount: 21, feedPeriodDays: 7, defaultIntervalDays: 30 }],
  ["şehadetname", { name: "Şehadetname", feedAmount: 7, feedPeriodDays: 7, defaultIntervalDays: 30 }]
]);

function normKey(v = "") {
  return String(v).trim().toLocaleLowerCase("tr-TR");
}

function parseNum(v, fallback = 3) {
  const n = Number(String(v ?? "").match(/\d+(\.\d+)?/)?.[0]);
  return Number.isFinite(n) ? n : fallback;
}

function tokenizeId(raw = "") {
  return String(raw)
    .toLowerCase()
    .split(/([0-9]+)/)
    .filter(Boolean)
    .map((part) => (/^\d+$/.test(part) ? Number(part) : part));
}

function compareNaturalKey(aKey, bKey) {
  const aParts = tokenizeId(aKey);
  const bParts = tokenizeId(bKey);
  const len = Math.max(aParts.length, bParts.length);

  for (let i = 0; i < len; i++) {
    const av = aParts[i];
    const bv = bParts[i];
    if (av === undefined) return -1;
    if (bv === undefined) return 1;
    if (typeof av === "number" && typeof bv === "number") {
      if (av !== bv) return av - bv;
    } else {
      const cmp = String(av).localeCompare(String(bv), "tr");
      if (cmp !== 0) return cmp;
    }
  }
  return 0;
}

function compareTaskOrder(a, b) {
  const aCurr = String(a?.curriculumId || "");
  const bCurr = String(b?.curriculumId || "");

  if (aCurr && bCurr) {
    const cmp = compareNaturalKey(aCurr, bCurr);
    if (cmp !== 0) return cmp;
  } else if (aCurr && !bCurr) {
    return -1;
  } else if (!aCurr && bCurr) {
    return 1;
  }

  const aTime = a?.createdAt?.toMillis?.() ?? 0;
  const bTime = b?.createdAt?.toMillis?.() ?? 0;
  if (aTime !== bTime) return aTime - bTime;

  return compareNaturalKey(a?.id || "", b?.id || "");
}

const state = {
  user: null,
  activeView: "tasks",
  activeAreaId: null,
  areas: [],
  tasks: [],
  feedLogs: [],
  rules: []
};

let unsubs = [];
let selectedCourseLevel = CURRICULUM_PROGRAMS[0]?.level ?? 1;

const areaListEl = document.getElementById("areaList");
const timelineEl = document.getElementById("timeline");
const rulesListEl = document.getElementById("rulesList");
const activeTitleEl = document.getElementById("activeTitle");
const activeMetaEl = document.getElementById("activeMeta");
const authGate = document.getElementById("authGate");
const authError = document.getElementById("authError");

function clearSubscriptions() {
  unsubs.forEach((fn) => fn());
  unsubs = [];
}

function subscribeUserData(uid) {
  clearSubscriptions();

  const areasRef = query(collection(db, "users", uid, "areas"), orderBy("createdAt", "asc"));
  const tasksRef = query(collection(db, "users", uid, "tasks"), orderBy("createdAt", "desc"));
  const logsRef = query(collection(db, "users", uid, "feedLogs"), orderBy("createdAt", "desc"));
  const rulesRef = query(collection(db, "users", uid, "rules"), orderBy("order", "asc"));

  unsubs.push(
    onSnapshot(areasRef, (snap) => {
      state.areas = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      if (!state.activeAreaId && state.areas[0]) {
        state.activeAreaId = state.areas[0].id;
      }
      render();
    }),
    onSnapshot(tasksRef, (snap) => {
      state.tasks = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      render();
    }),
    onSnapshot(logsRef, (snap) => {
      state.feedLogs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderAreas();
      renderStatusCounter();
    }),
    onSnapshot(rulesRef, (snap) => {
      state.rules = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderCurriculumView();
    })
  );
}

function isCurriculumTask(task) {
  return Boolean(task?.curriculumId);
}

function isCurriculumArea(area) {
  if (!area) return false;
  if (area.isCurriculum || STATIC_CURRICULUM_AREAS.has(normKey(area.name))) return true;
  return state.tasks.some((t) => t.areaId === area.id && Boolean(t.curriculumId));
}

function getAreaConfig(area) {
  const key = normKey(area?.name);
  const preset = STATIC_CURRICULUM_AREAS.get(key);
  if (preset && isCurriculumArea(area)) {
    return {
      feedAmount: preset.feedAmount,
      feedPeriodDays: preset.feedPeriodDays,
      defaultIntervalDays: preset.defaultIntervalDays
    };
  }
  return {
    feedAmount: parseNum(area?.feedAmount, 3),
    feedPeriodDays: Math.max(1, parseNum(area?.feedPeriodDays, 7)),
    defaultIntervalDays: key === "ezber çalışması" ? 7 : 30
  };
}

function canAreaRecur(area) {
  if (!area) return false;
  return RECURRING_AREA_KEYS.has(normKey(area.name)) || !isCurriculumArea(area);
}

function isTaskDueForRecurrence(task, now = Date.now()) {
  if (!task?.isRecurring) return false;
  if (task.status !== "done") return true;
  return Boolean(task.nextDueAt && now >= task.nextDueAt);
}

function getEffectiveTask(task, now = Date.now()) {
  if (task.isRecurring && task.status === "done" && task.nextDueAt && now >= task.nextDueAt) {
    return { ...task, status: "active", isReactivated: true };
  }
  return { ...task, isReactivated: false };
}

function getAreaSequenceMap(areaId, now = Date.now()) {
  const ordered = state.tasks
    .filter((t) => t.areaId === areaId)
    .sort(compareTaskOrder)
    .map((t) => getEffectiveTask(t, now));

  const roleById = new Map();
  let activeAssigned = false;

  for (const t of ordered) {
    if (t.status === "done" && !t.isReactivated) {
      roleById.set(t.id, "done");
      continue;
    }
    if (!activeAssigned) {
      activeAssigned = true;
      roleById.set(t.id, "active");
    } else {
      roleById.set(t.id, "locked");
    }
  }

  return { ordered, roleById };
}

function canCompleteTask(task) {
  if (!task) return false;
  const { ordered } = getAreaSequenceMap(task.areaId);
  const idx = ordered.findIndex((t) => t.id === task.id);
  if (idx <= 0) return true;
  return ordered.slice(0, idx).every((t) => t.status === "done" && !t.isReactivated);
}

function isAreaSaturated(area, now = Date.now()) {
  const cfg = getAreaConfig(area);
  const periodMs = cfg.feedPeriodDays * DAY_MS;

  const latestTaskDoneMs = state.tasks
    .filter((t) => t.areaId === area.id && t.status === "done")
    .reduce((max, t) => Math.max(max, t.completedAt ?? t.nextDueAt ?? 0), 0);

  const latestLogMs = state.feedLogs
    .filter((l) => l.areaId === area.id && (Number(l.amount) || 0) > 0)
    .reduce((max, l) => Math.max(max, l.createdAt?.toMillis?.() ?? 0), 0);

  const lastFedMs = Math.max(latestTaskDoneMs, latestLogMs);
  if (!lastFedMs) return false;

  const hasUnfedRecurringDue = state.tasks.some(
    (t) => t.areaId === area.id && t.isRecurring && isTaskDueForRecurrence(t, now) && t.status !== "done"
  );
  if (hasUnfedRecurringDue) return false;

  return now - lastFedMs < periodMs;
}

function getAreaXp(area, now = Date.now()) {
  const logsSum = state.feedLogs
    .filter((l) => l.areaId === area.id)
    .reduce((sum, l) => sum + (Number(l.amount) || 0), 0);

  if (!XP_AREA_KEYS.has(normKey(area.name))) {
    return logsSum;
  }

  if (logsSum > 0) return logsSum;

  const cfg = getAreaConfig(area);
  return isAreaSaturated(area, now) ? 0 : -cfg.feedAmount;
}

function renderStatusCounter() {
  const counterEl = document.getElementById("statusCounter");
  if (!counterEl) return;

  const now = Date.now();
  const areaXpSum = state.areas.reduce((sum, a) => sum + getAreaXp(a, now), 0);
  const orphanCustomLogsXp = state.feedLogs
    .filter((l) => l.isCustom && !state.areas.some((a) => a.id === l.areaId))
    .reduce((sum, l) => sum + (Number(l.amount) || 0), 0);
  const totalXp = areaXpSum + orphanCustomLogsXp;

  counterEl.innerHTML = `
    <div class="xp-summary">
      <div class="xp-pill total"><strong>Tecrübe Puanı</strong><span>${totalXp}</span></div>
    </div>
  `;
}

async function saveArea(payload, id = "") {
  if (!state.user) return;
  const uid = state.user.uid;
  if (id) {
    const existing = state.areas.find((a) => a.id === id);
    if (isCurriculumArea(existing)) return;
    await updateDoc(doc(db, "users", uid, "areas", id), {
      name: payload.name,
      feedPeriodDays: Math.max(1, parseNum(payload.feedPeriodDays, 7)),
      feedAmount: Math.max(0, parseNum(payload.feedAmount, 3))
    });
  } else {
    const ref = doc(collection(db, "users", uid, "areas"));
    await setDoc(ref, {
      name: payload.name,
      feedPeriodDays: Math.max(1, parseNum(payload.feedPeriodDays, 7)),
      feedAmount: Math.max(0, parseNum(payload.feedAmount, 3)),
      isCurriculum: false,
      createdAt: serverTimestamp()
    });
    state.activeAreaId = ref.id;
  }
}

async function removeArea(id) {
  if (!state.user || !id) return;
  const uid = state.user.uid;
  await deleteDoc(doc(db, "users", uid, "areas", id));

  const relatedTasks = state.tasks.filter((t) => t.areaId === id);
  const relatedLogs = state.feedLogs.filter((l) => l.areaId === id);
  await Promise.all([
    ...relatedTasks.map((t) => deleteDoc(doc(db, "users", uid, "tasks", t.id))),
    ...relatedLogs.map((l) => deleteDoc(doc(db, "users", uid, "feedLogs", l.id)))
  ]);

  if (state.activeAreaId === id) {
    state.activeAreaId = state.areas.find((a) => a.id !== id)?.id || null;
  }
}

async function confirmAndRemoveArea(area) {
  if (!area) return;
  const ok = window.confirm(`"${area.name}" alanı ve bağlı tüm vazifeleri silinsin mi?`);
  if (!ok) return;
  await removeArea(area.id);
  render();
}

async function saveTask(payload, id = "") {
  if (!state.user) return;
  const uid = state.user.uid;
  const prev = id ? state.tasks.find((t) => t.id === id) : null;
  const targetAreaId = prev?.areaId || state.activeAreaId || state.areas[0]?.id;
  const area = state.areas.find((a) => a.id === targetAreaId);
  if (!area) return;
  state.activeAreaId = area.id;

  const areaCfg = getAreaConfig(area);
  const now = Date.now();
  const requestedDone = payload.status === "done";

  if (prev && isCurriculumTask(prev)) {
    const intervalDays = prev.isRecurring
      ? Math.max(1, parseNum(payload.intervalDays, prev.intervalDays || areaCfg.defaultIntervalDays))
      : null;

    let nextStatus = requestedDone ? "done" : prev.status || "active";
    if (nextStatus === "done" && !canCompleteTask(prev)) {
      nextStatus = "active";
    }

    const updateData = {
      status: nextStatus,
      completedAt: nextStatus === "done" ? now : prev.completedAt ?? null
    };

    if (prev.isRecurring) {
      updateData.intervalDays = intervalDays;
      if (nextStatus === "done") {
        updateData.nextDueAt = now + intervalDays * DAY_MS;
      }
    }

    await updateDoc(doc(db, "users", uid, "tasks", id), updateData);

    if (prev.status !== "done" && nextStatus === "done") {
      const logEntry = {
        areaId: area.id,
        taskId: id,
        amount: areaCfg.feedAmount,
        isCustom: false,
        createdAt: { toMillis: () => now }
      };
      state.feedLogs = [logEntry, ...state.feedLogs];
      renderStatusCounter();
      await addDoc(collection(db, "users", uid, "feedLogs"), {
        areaId: area.id,
        taskId: id,
        amount: areaCfg.feedAmount,
        isCustom: false,
        createdAt: serverTimestamp()
      });
    }
    return;
  }

  const isRecurring = Boolean(payload.isRecurring);
  const intervalDays = isRecurring
    ? Math.max(1, parseNum(payload.intervalDays, areaCfg.defaultIntervalDays))
    : null;

  let status = requestedDone ? "done" : prev?.status || "active";
  if (prev && status === "done" && !canCompleteTask(prev)) {
    status = "active";
  }

  const feedAmount = Math.max(0, parseNum(payload.feedAmount, areaCfg.feedAmount));

  const nextPayload = {
    areaId: area.id,
    title: String(payload.title || prev?.title || "").trim(),
    feedAmount,
    isRecurring,
    intervalDays,
    status,
    completedAt: status === "done" ? now : prev?.completedAt ?? null,
    nextDueAt: isRecurring && status === "done" ? now + intervalDays * DAY_MS : prev?.nextDueAt ?? null
  };

  let taskId = id;
  if (id) {
    await updateDoc(doc(db, "users", uid, "tasks", id), nextPayload);
  } else {
    const ref = doc(collection(db, "users", uid, "tasks"));
    taskId = ref.id;
    await setDoc(ref, {
      ...nextPayload,
      curriculumId: null,
      createdAt: serverTimestamp()
    });
  }

  if (prev?.status !== "done" && status === "done") {
    const logEntry = {
      areaId: area.id,
      taskId,
      amount: feedAmount,
      isCustom: true,
      createdAt: { toMillis: () => now }
    };
    state.feedLogs = [logEntry, ...state.feedLogs];
    renderStatusCounter();
    await addDoc(collection(db, "users", uid, "feedLogs"), {
      areaId: area.id,
      taskId,
      amount: feedAmount,
      isCustom: true,
      createdAt: serverTimestamp()
    });
  }
}

async function completeTaskAction(taskId) {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task) return;
  await saveTask(
    {
      title: task.title,
      feedAmount: task.feedAmount,
      isRecurring: task.isRecurring,
      intervalDays: task.intervalDays,
      status: "done"
    },
    task.id
  );
}

async function removeTask(id) {
  if (!state.user || !id) return;
  const target = state.tasks.find((t) => t.id === id);
  if (target && isCurriculumTask(target)) return;
  await deleteDoc(doc(db, "users", state.user.uid, "tasks", id));
}

function renderAreas() {
  const now = Date.now();
  areaListEl.innerHTML = "";
  state.areas.forEach((area) => {
    const li = document.createElement("li");
    const btn = document.createElement("button");
    const lockedArea = isCurriculumArea(area);
    const frameClass = isAreaSaturated(area, now) ? "area-saturated" : "area-hungry";
    const isSelected = area.id === state.activeAreaId ? "active" : "";

    btn.type = "button";
    btn.className = `area-item ${isSelected} ${frameClass}`;
    btn.innerHTML = `
      <span>${area.name}</span>
      <span class="area-actions">
        ${lockedArea ? "" : `<span class="area-edit-btn" title="Alanı düzenle">✎</span>`}
        <span class="area-delete-btn" title="Alanı sil" aria-label="${area.name} alanını sil">🗑</span>
      </span>
    `;

    btn.onclick = (e) => {
      if (!lockedArea && e.target.closest(".area-edit-btn")) {
        e.stopPropagation();
        openAreaModal(area);
        return;
      }
      if (e.target.closest(".area-delete-btn")) {
        e.stopPropagation();
        confirmAndRemoveArea(area);
        return;
      }
      state.activeAreaId = area.id;
      switchView("tasks");
      document.getElementById("sidebar").classList.remove("open");
      render();
    };

    li.appendChild(btn);
    areaListEl.appendChild(li);
  });
}

function renderTimeline() {
  const now = Date.now();
  const area = state.areas.find((a) => a.id === state.activeAreaId);
  if (state.activeView === "tasks") {
    const cfg = area ? getAreaConfig(area) : null;
    activeTitleEl.textContent = area ? area.name : "Alan Seçiniz";
    activeMetaEl.textContent = area
      ? `Besleme: ${cfg.feedPeriodDays} günde bir • BM ${cfg.feedAmount} • ${isAreaSaturated(area, now) ? "Doymuş" : "Aç"}`
      : "";
  }

  if (!state.activeAreaId) {
    timelineEl.innerHTML = `<div class="info-card glass"><p>Önce bir alan seç veya oluştur.</p></div>`;
    return;
  }

  const { ordered, roleById } = getAreaSequenceMap(state.activeAreaId, now);

  /* Aşağıdan yukarıya ilerleme: eski vazifeler altta, yeni vazifeler üstte */
  const tasks = [...ordered].reverse().map((t) => {
    const role = roleById.get(t.id) || "locked";
    return { ...t, displayStatus: role };
  });

  timelineEl.innerHTML = tasks.length
    ? tasks
        .map((t) => {
          const isLocked = t.displayStatus === "locked";
          const statusLabel =
            t.displayStatus === "done"
              ? "✓ Tamamlandı"
              : isLocked
              ? "Pasif (Sıra Bekliyor)"
              : "Aktif";
          const intervalText = t.isRecurring ? `<span>Her ${t.intervalDays || 30} günde</span>` : "";
          const sourceText = isCurriculumTask(t) ? "<span>Kur</span>" : "<span>Özel</span>";
          return `
      <article class="task-node glass ${t.displayStatus} ${isLocked ? "locked" : ""}" data-id="${t.id}">
        <div class="task-head">
          <strong class="task-title">${t.title}</strong>
          <span>${statusLabel}</span>
        </div>
        <div class="task-meta">
          <span>BM: ${parseNum(t.feedAmount, 3)}</span>
          ${intervalText}
          ${sourceText}
        </div>
      </article>`;
        })
        .join("")
    : `<div class="info-card glass"><p>Bu alanda henüz vazife yok. Sağ üstten ekle.</p></div>`;

  timelineEl.onclick = (e) => {
    const node = e.target.closest(".task-node");
    if (!node || !timelineEl.contains(node)) return;

    if (node.classList.contains("locked")) {
      activeMetaEl.textContent = "Önce sıradaki aktif vazifeyi tamamla.";
      return;
    }

    const task = state.tasks.find((t) => t.id === node.dataset.id);
    if (task) openTaskModal(task);
  };
}

function renderGuidelinesModal() {
  const body = document.getElementById("guidelinesBody");
  if (!body) return;
  body.innerHTML = CURRICULUM_GUIDELINES.map(
    (g) => `
      <div class="guideline-box">
        <strong>${g.title}</strong>
        <ul>${g.items.map((item) => `<li>${item}</li>`).join("")}</ul>
      </div>`
  ).join("");
}

function renderCurriculumView() {
  const tabsEl = document.getElementById("courseTabs");
  if (!tabsEl || !rulesListEl) return;

  tabsEl.innerHTML = CURRICULUM_PROGRAMS.map(
    (prog) => `
      <button type="button" class="course-tab ${prog.level === selectedCourseLevel ? "active" : ""}" data-level="${prog.level}">
        ${prog.title}
      </button>`
  ).join("");

  tabsEl.querySelectorAll(".course-tab").forEach((btn) => {
    btn.onclick = () => {
      selectedCourseLevel = Number(btn.dataset.level);
      renderCurriculumView();
    };
  });

  const activeProg =
    CURRICULUM_PROGRAMS.find((p) => p.level === selectedCourseLevel) || CURRICULUM_PROGRAMS[0];

  rulesListEl.innerHTML = activeProg.tasks
    .map((task) => {
      const added = state.tasks.some((t) => t.curriculumId === task.id);
      return `
        <div class="info-card glass">
          <strong>${task.title}</strong>
          <p>Alan: ${task.areaName}</p>
          <div class="rule-tags">
            <span>${task.isRecurring ? `Tekrarlı (${task.intervalDays || 30}g)` : "Tekrarsız"}</span>
            <span>BM: ${parseNum(task.feedAmount, 3)}</span>
            <span>${added ? "✓ Eklendi" : "Hazır"}</span>
          </div>
        </div>`;
    })
    .join("");
}

async function importSelectedCourse() {
  if (!state.user) return;
  const uid = state.user.uid;
  const prog =
    CURRICULUM_PROGRAMS.find((p) => p.level === selectedCourseLevel) || CURRICULUM_PROGRAMS[0];
  if (!prog) return;

  const btn = document.getElementById("importSelectedCourseBtn");
  if (btn) btn.disabled = true;

  try {
    const areaIdByKey = new Map(
      state.areas.map((a) => {
        const k = normKey(a.name);
        const canonical = STATIC_CURRICULUM_AREAS.get(k)?.name || a.name;
        return [normKey(canonical), a.id];
      })
    );
    const existingCurriculumIds = new Set(state.tasks.map((t) => t.curriculumId).filter(Boolean));
    const areaHasActiveSeq = new Set(
      state.tasks.filter((t) => !t.isRecurring && t.status === "active").map((t) => t.areaId)
    );

    const pendingWrites = [];

    for (const task of prog.tasks) {
      const rawKey = normKey(task.areaName);
      const preset = STATIC_CURRICULUM_AREAS.get(rawKey);
      const canonicalName = preset?.name || task.areaName;
      const key = normKey(canonicalName);
      let areaId = areaIdByKey.get(key);
      const areaDef = DEFAULT_AREAS.find((a) => normKey(a.name) === key);

      if (!areaId) {
        const areaRef = doc(collection(db, "users", uid, "areas"));
        areaId = areaRef.id;
        areaIdByKey.set(key, areaId);
        pendingWrites.push({
          ref: areaRef,
          data: {
            name: canonicalName,
            feedPeriodDays: preset?.feedPeriodDays ?? parseNum(areaDef?.feedPeriodDays, 7),
            feedAmount: preset?.feedAmount ?? parseNum(areaDef?.feedAmount, 3),
            isCurriculum: true,
            createdAt: serverTimestamp()
          }
        });
      }

      if (!existingCurriculumIds.has(task.id)) {
        existingCurriculumIds.add(task.id);
        const canRecur = RECURRING_AREA_KEYS.has(key);
        const isRecurring = canRecur ? Boolean(task.isRecurring) : false;
        const intervalDays = isRecurring
          ? Math.max(1, parseNum(task.intervalDays, preset?.defaultIntervalDays ?? 30))
          : null;

        let initialStatus = "pending";
        if (!isRecurring && !areaHasActiveSeq.has(areaId)) {
          initialStatus = "active";
          areaHasActiveSeq.add(areaId);
        } else if (isRecurring) {
          initialStatus = "active";
        }

        const taskRef = doc(collection(db, "users", uid, "tasks"));
        pendingWrites.push({
          ref: taskRef,
          data: {
            areaId,
            curriculumId: task.id,
            courseLevel: prog.level,
            title: task.title,
            feedAmount: preset?.feedAmount ?? parseNum(task.feedAmount, 3),
            isRecurring,
            intervalDays,
            status: initialStatus,
            completedAt: null,
            nextDueAt: isRecurring ? Date.now() : null,
            createdAt: serverTimestamp()
          }
        });
      }
    }

    const CHUNK_SIZE = 400;
    for (let i = 0; i < pendingWrites.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      pendingWrites.slice(i, i + CHUNK_SIZE).forEach(({ ref, data }) => batch.set(ref, data));
      await batch.commit();
    }

    switchView("tasks");
  } finally {
    if (btn) btn.disabled = false;
  }
}

function switchView(view) {
  const nextView = view === "rules" ? "rules" : "tasks";
  state.activeView = nextView;
  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.view === nextView));
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === `view-${nextView}`));
  if (nextView === "rules") {
    activeTitleEl.textContent = "Kur Listesi";
    activeMetaEl.textContent = "Statik kur programları";
  } else {
    renderTimeline();
  }
}

function render() {
  renderAreas();
  renderStatusCounter();
  renderTimeline();
  renderCurriculumView();
}

/* Modallar */
const taskModal = document.getElementById("taskModal");
const areaModal = document.getElementById("areaModal");
const taskRecurring = document.getElementById("taskRecurring");
const intervalWrapper = document.getElementById("intervalWrapper");
const taskTitleInput = document.getElementById("taskTitle");
const taskFeedInput = document.getElementById("taskFeedAmount");
const taskIntervalInput = document.getElementById("taskInterval");
const completeTaskBtn = document.getElementById("completeTaskBtn");
const deleteTaskBtn = document.getElementById("deleteTaskBtn");

if (taskRecurring) {
  taskRecurring.onchange = () => {
    intervalWrapper?.classList.toggle("hidden", taskRecurring.value !== "true");
  };
}

function openTaskModal(task = null) {
  const area = state.areas.find((a) => a.id === (task?.areaId || state.activeAreaId)) || state.areas[0];
  const areaCfg = getAreaConfig(area);
  const fromCurriculum = task ? isCurriculumTask(task) : false;
  const isRecurringCurriculum = fromCurriculum && Boolean(task.isRecurring);

  const titleEl = document.getElementById("taskModalTitle");
  const idEl = document.getElementById("taskId");

  if (titleEl) {
    titleEl.textContent = !task
      ? "Vazife Ekle"
      : fromCurriculum
      ? "Kur Vazifesi"
      : "Vazifeyi Düzenle";
  }

  if (idEl) idEl.value = task?.id || "";
  if (taskTitleInput) {
    taskTitleInput.value = task?.title || "";
    taskTitleInput.disabled = fromCurriculum;
  }
  if (taskFeedInput) {
    taskFeedInput.value = task ? parseNum(task.feedAmount, areaCfg.feedAmount) : areaCfg.feedAmount;
    taskFeedInput.disabled = fromCurriculum;
  }
  if (taskRecurring) {
    taskRecurring.value = task ? String(Boolean(task.isRecurring)) : "false";
    taskRecurring.disabled = fromCurriculum;
  }
  if (taskIntervalInput) {
    taskIntervalInput.value = task?.intervalDays || areaCfg.defaultIntervalDays;
    taskIntervalInput.disabled = fromCurriculum && !isRecurringCurriculum;
  }

  intervalWrapper?.classList.toggle(
    "hidden",
    fromCurriculum ? !isRecurringCurriculum : taskRecurring?.value !== "true"
  );

  completeTaskBtn?.classList.toggle("hidden", !task || task.status === "done");
  deleteTaskBtn?.classList.toggle("hidden", !task || fromCurriculum);

  taskModal?.classList.add("open");
}

function openAreaModal(area = null) {
  const locked = area ? isCurriculumArea(area) : false;
  const nameInput = document.getElementById("areaName");
  const periodInput = document.getElementById("areaFeedPeriod");
  const amountInput = document.getElementById("areaFeedAmount");
  const idInput = document.getElementById("areaId");
  const titleEl = document.getElementById("areaModalTitle");
  const submitBtn = document.querySelector('#areaForm button[type="submit"]');

  if (titleEl) {
    titleEl.textContent = area
      ? locked
        ? "Kur Alanı (Statik)"
        : "Alanı Düzenle"
      : "Yeni Alan";
  }

  if (idInput) idInput.value = area?.id || "";
  if (nameInput) {
    nameInput.value = area?.name || "";
    nameInput.disabled = locked;
  }
  if (periodInput) {
    periodInput.value = area ? getAreaConfig(area).feedPeriodDays : 7;
    periodInput.disabled = locked;
  }
  if (amountInput) {
    amountInput.value = area ? getAreaConfig(area).feedAmount : 3;
    amountInput.disabled = locked;
  }
  deleteAreaBtn?.classList.toggle("hidden", !area || locked);
  if (submitBtn) submitBtn.classList.toggle("hidden", locked);

  areaModal?.classList.add("open");
}

const taskFormEl = document.getElementById("taskForm");
if (taskFormEl) {
  taskFormEl.onsubmit = async (e) => {
    e.preventDefault();
    const submitBtn = e.currentTarget.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;

    try {
      const id = document.getElementById("taskId")?.value || "";
      const prev = id ? state.tasks.find((t) => t.id === id) : null;
      await saveTask(
        {
          title: taskTitleInput?.value.trim() || "",
          feedAmount: parseNum(taskFeedInput?.value, 3),
          isRecurring: taskRecurring?.value === "true",
          intervalDays: parseNum(taskIntervalInput?.value, 30),
          status: prev?.status === "done" ? "done" : "active"
        },
        id
      );
      taskModal?.classList.remove("open");
    } catch (err) {
      console.error("Vazife kaydedilemedi:", err);
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  };
}

if (completeTaskBtn) {
  completeTaskBtn.onclick = async () => {
    const id = document.getElementById("taskId")?.value || "";
    if (!id) return;
    await completeTaskAction(id);
    taskModal?.classList.remove("open");
  };
}

const deleteAreaBtn = document.getElementById("deleteAreaBtn");

if (deleteTaskBtn) {
  deleteTaskBtn.onclick = async () => {
    const id = document.getElementById("taskId")?.value || "";
    if (!id) return;
    await removeTask(id);
    taskModal?.classList.remove("open");
  };
}

const areaFormEl = document.getElementById("areaForm");
if (areaFormEl) {
  areaFormEl.onsubmit = async (e) => {
    e.preventDefault();
    const id = document.getElementById("areaId")?.value || "";
    await saveArea(
      {
        name: document.getElementById("areaName")?.value.trim() || "",
        feedPeriodDays: parseNum(document.getElementById("areaFeedPeriod")?.value, 7),
        feedAmount: parseNum(document.getElementById("areaFeedAmount")?.value, 3)
      },
      id
    );
    areaModal?.classList.remove("open");
  };
}

if (deleteAreaBtn) {
  deleteAreaBtn.onclick = async () => {
    const id = document.getElementById("areaId")?.value || "";
    if (!id) return;
    await removeArea(id);
    areaModal?.classList.remove("open");
  };
}

document.getElementById("openTaskModalBtn")?.addEventListener("click", () => openTaskModal());
document.getElementById("openAreaModalBtn")?.addEventListener("click", () => openAreaModal());
document.getElementById("openSidebarBtn")?.addEventListener("click", () => document.getElementById("sidebar")?.classList.add("open"));
document.getElementById("closeSidebarBtn")?.addEventListener("click", () => document.getElementById("sidebar")?.classList.remove("open"));
document.getElementById("openGuidelinesBtn")?.addEventListener("click", () => {
  renderGuidelinesModal();
  document.getElementById("guidelinesModal")?.classList.add("open");
});
document.getElementById("importSelectedCourseBtn")?.addEventListener("click", importSelectedCourse);

document.querySelectorAll("[data-close]").forEach((btn) => {
  btn.onclick = () => document.getElementById(btn.dataset.close)?.classList.remove("open");
});

document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.onclick = () => {
    switchView(btn.dataset.view);
    document.getElementById("sidebar")?.classList.remove("open");
  };
});

getRedirectResult(auth).catch((err) => {
  if (err?.code) authError.textContent = "Google girişi başarısız: " + err.message;
});

const isStandalonePwa =
  window.matchMedia("(display-mode: standalone)").matches ||
  window.navigator.standalone === true;

const googleLoginBtn = document.getElementById("googleLoginBtn");
if (googleLoginBtn) {
  googleLoginBtn.onclick = async () => {
    authError.textContent = "";
    try {
      if (isStandalonePwa) {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      if (
        err?.code === "auth/popup-blocked" ||
        err?.code === "auth/operation-not-supported-in-this-environment"
      ) {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      if (err?.code === "auth/popup-closed-by-user") {
        authError.textContent = "Giriş penceresi kapatıldı. Tekrar deneyin.";
        return;
      }
      authError.textContent = `Google girişi başarısız (${err?.code || "unknown"}): ${err?.message || ""}`;
    }
  };
}

const emailAuthFormEl = document.getElementById("emailAuthForm");
if (emailAuthFormEl) {
  emailAuthFormEl.onsubmit = async (e) => {
    e.preventDefault();
    authError.textContent = "";
    try {
      await signInWithEmailAndPassword(
        auth,
        document.getElementById("authEmail")?.value.trim() || "",
        document.getElementById("authPassword")?.value || ""
      );
    } catch {
      authError.textContent = "Giriş yapılamadı: E-posta veya şifre hatalı.";
    }
  };
}

document.getElementById("registerBtn")?.addEventListener("click", async () => {
  authError.textContent = "";
  const email = document.getElementById("authEmail")?.value.trim() || "";
  const password = document.getElementById("authPassword")?.value || "";
  if (password.length < 6) {
    authError.textContent = "Şifre en az 6 karakter olmalı.";
    return;
  }
  try {
    await createUserWithEmailAndPassword(auth, email, password);
  } catch (err) {
    authError.textContent = err.message;
  }
});

document.getElementById("logoutBtn")?.addEventListener("click", () => signOut(auth));

onAuthStateChanged(auth, (user) => {
  state.user = user;
  authGate?.classList.toggle("hidden", Boolean(user));
  if (user) {
    subscribeUserData(user.uid);
  } else {
    clearSubscriptions();
    state.areas = [];
    state.tasks = [];
    state.feedLogs = [];
    state.rules = [];
    activeTitleEl.textContent = "Giriş Gerekli";
    activeMetaEl.textContent = "Firestore verilerine erişmek için oturum aç.";
    render();
  }
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}