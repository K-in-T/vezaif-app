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
const analyticsGridEl = document.getElementById("analyticsGrid");
const rulesListEl = document.getElementById("rulesList");
const activeTitleEl = document.getElementById("activeTitle");
const activeMetaEl = document.getElementById("activeMeta");
const authGate = document.getElementById("authGate");
const authError = document.getElementById("authError");

const isStandalone =
  window.matchMedia("(display-mode: standalone)").matches ||
  window.navigator.standalone === true;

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
      renderStatusCounter();
      renderTimeline();
      renderAnalytics();
      renderCurriculumView();
    }),
    onSnapshot(logsRef, (snap) => {
      state.feedLogs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderAnalytics();
    }),
    onSnapshot(rulesRef, (snap) => {
      state.rules = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderCurriculumView();
    })
  );
}

function getLast14DayRatio(areaId) {
  const cutoff = Date.now() - 14 * 24 * 60 * 60 * 1000;
  const days = new Set(
    state.feedLogs
      .filter((l) => l.areaId === areaId && (l.createdAt?.toMillis?.() ?? 0) >= cutoff)
      .map((l) => new Date(l.createdAt.toMillis()).toISOString().slice(0, 10))
  );
  return Math.round((days.size / 14) * 100);
}

function renderStatusCounter() {
  const counterEl = document.getElementById("statusCounter");
  if (!counterEl) return;

  const list = state.activeAreaId
    ? state.tasks.filter((t) => t.areaId === state.activeAreaId)
    : state.tasks;

  const doneCount = list.filter((t) => t.status === "done").length;
  const activeCount = list.filter((t) => t.status === "active").length;
  const pendingCount = list.filter((t) => t.status === "pending").length;

  counterEl.innerHTML = `
    <span class="counter-pill done">Tamamlanan: ${doneCount}</span>
    <span class="counter-pill">Aktif: ${activeCount}</span>
    <span class="counter-pill warn">Yapılmayan / Bekleyen: ${pendingCount}</span>
  `;
}

async function saveArea(payload, id = "") {
  if (!state.user) return;
  const uid = state.user.uid;
  if (id) {
    await updateDoc(doc(db, "users", uid, "areas", id), payload);
  } else {
    const ref = doc(collection(db, "users", uid, "areas"));
    await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    state.activeAreaId = ref.id;
  }
}

async function removeArea(id) {
  if (!state.user || !id) return;
  const uid = state.user.uid;
  await deleteDoc(doc(db, "users", uid, "areas", id));
  const related = state.tasks.filter((t) => t.areaId === id);
  await Promise.all(related.map((t) => deleteDoc(doc(db, "users", uid, "tasks", t.id))));
  if (state.activeAreaId === id) {
    state.activeAreaId = state.areas.find((a) => a.id !== id)?.id || null;
  }
}

async function saveTask(payload, id = "") {
  if (!state.user || !state.activeAreaId) return;
  const uid = state.user.uid;
  const prev = id ? state.tasks.find((t) => t.id === id) : null;

  let nextPayload = { ...payload, areaId: state.activeAreaId };
  if (nextPayload.status === "done") {
    nextPayload.progress = 100;
  }

  let taskId = id;
  if (id) {
    await updateDoc(doc(db, "users", uid, "tasks", id), nextPayload);
  } else {
    const ref = doc(collection(db, "users", uid, "tasks"));
    taskId = ref.id;
    await setDoc(ref, {
      ...nextPayload,
      nextDueAt: nextPayload.isRecurring ? Date.now() : null,
      createdAt: serverTimestamp()
    });
  }

  const prevProgress = prev?.progress ?? 0;
  if (nextPayload.progress > prevProgress) {
    await addDoc(collection(db, "users", uid, "feedLogs"), {
      areaId: state.activeAreaId,
      taskId,
      amount: nextPayload.progress - prevProgress,
      createdAt: serverTimestamp()
    });
  }
}

async function removeTask(id) {
  if (!state.user || !id) return;
  await deleteDoc(doc(db, "users", uid, "tasks", id));
}

function renderAreas() {
  areaListEl.innerHTML = "";
  state.areas.forEach((area) => {
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.className = `area-item ${area.id === state.activeAreaId ? "active" : ""}`;
    btn.innerHTML = `<span>${area.name}</span><span class="area-edit-btn" title="Alanı düzenle">✎</span>`;
    btn.onclick = (e) => {
      if (e.target.classList.contains("area-edit-btn")) {
        openAreaModal(area);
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
  const area = state.areas.find((a) => a.id === state.activeAreaId);
  if (state.activeView === "tasks") {
    activeTitleEl.textContent = area ? area.name : "Alan Seçiniz";
    activeMetaEl.textContent = area
      ? `Besleme: ${area.feedPeriodDays} günde bir • ${area.feedAmount}`
      : "";
  }

  const tasks = state.tasks.filter((t) => t.areaId === state.activeAreaId);
  timelineEl.innerHTML = tasks.length
    ? tasks
        .map(
          (t) => `
      <article class="task-node glass ${t.status}" data-id="${t.id}">
        <div class="task-head">
          <strong class="task-title">${t.title}</strong>
          <span>${t.status === "done" ? "✓ Tamamlandı" : t.status === "active" ? "Sıradaki" : "Bekliyor"}</span>
        </div>
        <div class="task-meta">
          <span>${t.isRecurring ? `Tekrarlı • Her ${t.intervalDays} günde` : "Tekrarsız"}</span>
          <span>İlerleme: %${t.progress ?? 0}</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${t.progress ?? 0}%"></div>
        </div>
      </article>`
        )
        .join("")
    : `<div class="info-card glass"><p>Bu alanda henüz vazife yok. Sağ üstten ekle.</p></div>`;

  timelineEl.querySelectorAll(".task-node").forEach((node) => {
    node.onclick = () => {
      const task = state.tasks.find((t) => t.id === node.dataset.id);
      if (task) openTaskModal(task);
    };
  });
}

function renderAnalytics() {
  analyticsGridEl.innerHTML = state.areas
    .map((area) => {
      const list = state.tasks.filter((t) => t.areaId === area.id);
      const done = list.filter((t) => t.status === "done").length;
      const pct = list.length ? Math.round((done / list.length) * 100) : 0;
      const ratio14 = getLast14DayRatio(area.id);
      return `
        <div class="info-card glass">
          <strong>${area.name}</strong>
          <p>${done} / ${list.length} vazife tamamlandı (%${pct})</p>
          <p>14 günlük tutarlılık: %${ratio14} • ${area.feedPeriodDays} gün / ${area.feedAmount}</p>
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
        </div>`;
    })
    .join("");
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
            <span>${task.isRecurring ? `Tekrarlı (${task.intervalDays}g)` : "Tekrarsız"}</span>
            <span>Besleme: ${task.feedAmount}</span>
            ${task.cooldownDays ? `<span>Bekleme: ${task.cooldownDays}g</span>` : ""}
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
    const areaIdByName = new Map(state.areas.map((a) => [a.name, a.id]));
    const existingCurriculumIds = new Set(
      state.tasks.map((t) => t.curriculumId).filter(Boolean)
    );

    const pendingWrites = [];

    for (const task of prog.tasks) {
      let areaId = areaIdByName.get(task.areaName);
      if (!areaId) {
        const areaDef = DEFAULT_AREAS.find((a) => a.name === task.areaName) || {
          name: task.areaName,
          feedPeriodDays: task.intervalDays || 7,
          feedAmount: task.feedAmount || "1 birim"
        };
        const areaRef = doc(collection(db, "users", uid, "areas"));
        areaId = areaRef.id;
        areaIdByName.set(task.areaName, areaId);
        pendingWrites.push({
          ref: areaRef,
          data: {
            name: areaDef.name,
            feedPeriodDays: areaDef.feedPeriodDays,
            feedAmount: areaDef.feedAmount,
            createdAt: serverTimestamp()
          }
        });
      }

      if (!existingCurriculumIds.has(task.id)) {
        existingCurriculumIds.add(task.id);
        const taskRef = doc(collection(db, "users", uid, "tasks"));
        pendingWrites.push({
          ref: taskRef,
          data: {
            areaId,
            curriculumId: task.id,
            courseLevel: prog.level,
            title: task.title,
            isRecurring: Boolean(task.isRecurring),
            intervalDays: task.isRecurring ? task.intervalDays : null,
            cooldownDays: task.cooldownDays || null,
            feedAmount: task.feedAmount,
            progress: 0,
            status: "active",
            nextDueAt: task.isRecurring ? Date.now() : null,
            createdAt: serverTimestamp()
          }
        });
      }
    }

    const CHUNK_SIZE = 400;
    for (let i = 0; i < pendingWrites.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      pendingWrites.slice(i, i + CHUNK_SIZE).forEach(({ ref, data }) => {
        batch.set(ref, data);
      });
      await batch.commit();
    }

    switchView("tasks");
  } finally {
    if (btn) btn.disabled = false;
  }
}

function switchView(view) {
  state.activeView = view;
  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === `view-${view}`));
  if (view === "analytics") {
    activeTitleEl.textContent = "Analiz";
    activeMetaEl.textContent = "Alan bazlı ilerleme ve 14 günlük tutarlılık";
  } else if (view === "rules") {
    activeTitleEl.textContent = "Kur Listesi";
    activeMetaEl.textContent = "Programları incele ve tek tıkla alan/vazife aç";
  } else {
    renderTimeline();
  }
}

function render() {
  renderAreas();
  renderStatusCounter();
  renderTimeline();
  renderAnalytics();
  renderCurriculumView();
}

/* Modallar & Formlar */
const taskModal = document.getElementById("taskModal");
const areaModal = document.getElementById("areaModal");
const taskRecurring = document.getElementById("taskRecurring");
const intervalWrapper = document.getElementById("intervalWrapper");

taskRecurring.onchange = () => {
  intervalWrapper.classList.toggle("hidden", taskRecurring.value !== "true");
};

function openTaskModal(task = null) {
  document.getElementById("taskModalTitle").textContent = task ? "Vazifeyi Düzenle" : "Vazife Ekle";
  document.getElementById("taskId").value = task?.id || "";
  document.getElementById("taskTitle").value = task?.title || "";
  document.getElementById("taskRecurring").value = task ? String(Boolean(task.isRecurring)) : "false";
  document.getElementById("taskInterval").value = task?.intervalDays || 1;
  document.getElementById("taskProgress").value = task?.progress ?? 0;
  document.getElementById("taskStatus").value = task?.status || "active";
  document.getElementById("deleteTaskBtn").classList.toggle("hidden", !task);
  intervalWrapper.classList.toggle("hidden", taskRecurring.value !== "true");
  taskModal.classList.add("open");
}

function openAreaModal(area = null) {
  document.getElementById("areaModalTitle").textContent = area ? "Alanı Düzenle" : "Yeni Alan";
  document.getElementById("areaId").value = area?.id || "";
  document.getElementById("areaName").value = area?.name || "";
  document.getElementById("areaFeedPeriod").value = area?.feedPeriodDays || 7;
  document.getElementById("areaFeedAmount").value = area?.feedAmount || "";
  document.getElementById("deleteAreaBtn").classList.toggle("hidden", !area);
  areaModal.classList.add("open");
}

document.getElementById("taskForm").onsubmit = async (e) => {
  e.preventDefault();
  const id = document.getElementById("taskId").value;
  const isRecurring = document.getElementById("taskRecurring").value === "true";
  await saveTask(
    {
      title: document.getElementById("taskTitle").value.trim(),
      isRecurring,
      intervalDays: isRecurring ? Number(document.getElementById("taskInterval").value) : null,
      progress: Number(document.getElementById("taskProgress").value),
      status: document.getElementById("taskStatus").value
    },
    id
  );
  taskModal.classList.remove("open");
};

document.getElementById("deleteTaskBtn").onclick = async () => {
  await removeTask(document.getElementById("taskId").value);
  taskModal.classList.remove("open");
};

document.getElementById("areaForm").onsubmit = async (e) => {
  e.preventDefault();
  const id = document.getElementById("areaId").value;
  await saveArea(
    {
      name: document.getElementById("areaName").value.trim(),
      feedPeriodDays: Number(document.getElementById("areaFeedPeriod").value),
      feedAmount: document.getElementById("areaFeedAmount").value.trim()
    },
    id
  );
  areaModal.classList.remove("open");
};

document.getElementById("deleteAreaBtn").onclick = async () => {
  await removeArea(document.getElementById("areaId").value);
  areaModal.classList.remove("open");
};

document.getElementById("openTaskModalBtn").onclick = () => openTaskModal();
document.getElementById("openAreaModalBtn").onclick = () => openAreaModal();
document.getElementById("openSidebarBtn").onclick = () => document.getElementById("sidebar").classList.add("open");
document.getElementById("closeSidebarBtn").onclick = () => document.getElementById("sidebar").classList.remove("open");
document.getElementById("openGuidelinesBtn")?.addEventListener("click", () => {
  renderGuidelinesModal();
  document.getElementById("guidelinesModal")?.classList.add("open");
});
document.getElementById("importSelectedCourseBtn")?.addEventListener("click", importSelectedCourse);

document.querySelectorAll("[data-close]").forEach((btn) => {
  btn.onclick = () => document.getElementById(btn.dataset.close).classList.remove("open");
});

document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.onclick = () => {
    switchView(btn.dataset.view);
    document.getElementById("sidebar").classList.remove("open");
  };
});

getRedirectResult(auth).catch((err) => {
  if (err?.code) {
    authError.textContent = "Google girişi başarısız: " + err.message;
  }
});

document.getElementById("googleLoginBtn").onclick = async () => {
  authError.textContent = "";
  try {
    if (isStandalone) {
      await signInWithRedirect(auth, googleProvider);
      return;
    }
    await signInWithPopup(auth, googleProvider);
  } catch (err) {
    if (err.code === "auth/popup-blocked") {
      await signInWithRedirect(auth, googleProvider);
      return;
    }
    authError.textContent = "Google girişi başarısız: " + err.message;
  }
};

document.getElementById("emailAuthForm").onsubmit = async (e) => {
  e.preventDefault();
  authError.textContent = "";
  const email = document.getElementById("authEmail").value.trim();
  const password = document.getElementById("authPassword").value;
  try {
    await signInWithEmailAndPassword(auth, email, password);
  } catch (err) {
    authError.textContent = "Giriş yapılamadı: E-posta veya şifre hatalı.";
  }
};

document.getElementById("registerBtn").onclick = async () => {
  authError.textContent = "";
  const email = document.getElementById("authEmail").value.trim();
  const password = document.getElementById("authPassword").value;

  if (password.length < 6) {
    authError.textContent = "Şifre en az 6 karakter olmalı.";
    return;
  }

  try {
    await createUserWithEmailAndPassword(auth, email, password);
  } catch (err) {
    if (err.code === "auth/email-already-in-use") {
      authError.textContent = "Bu e-posta zaten kayıtlı; Giriş Yap ile dene.";
    } else if (err.code === "auth/invalid-email") {
      authError.textContent = "Geçerli bir e-posta adresi gir.";
    } else {
      authError.textContent = "Kayıt başarısız: " + err.message;
    }
  }
};

document.getElementById("logoutBtn")?.addEventListener("click", () => signOut(auth));

onAuthStateChanged(auth, (user) => {
  state.user = user;
  authGate.classList.toggle("hidden", Boolean(user));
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