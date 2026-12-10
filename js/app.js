import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  doc,
  getDoc,
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

import {
  registerWithEmail,
  loginWithEmail,
  loginWithGoogle,
  logoutUser
} from "./auth.js";
import { evaluateDailyOrbs, renderOrbitView } from "./orbit-view.js";
import { renderChainView, drawChainConnections } from "./chain-view.js";

let currentUser = null;
let userProfile = null;
let tasks = [];
let unsubscribeTasks = null;
let isRegisterMode = false;
let selectedTaskForEdit = null;

// DOM Referansları
const authScreen = document.getElementById("auth-screen");
const appShell = document.getElementById("app-shell");
const tabLogin = document.getElementById("tab-login");
const tabRegister = document.getElementById("tab-register");
const registerFields = document.getElementById("register-fields");
const authForm = document.getElementById("auth-form");
const authError = document.getElementById("auth-error");

// 1. Giriş / Kayıt Sekme Geçişi
tabLogin.addEventListener("click", () => {
  isRegisterMode = false;
  tabLogin.classList.add("active");
  tabRegister.classList.remove("active");
  registerFields.classList.add("hidden");
  document.getElementById("auth-submit-btn").textContent = "Yörüngeye Gir";
  authError.textContent = "";
});

tabRegister.addEventListener("click", () => {
  isRegisterMode = true;
  tabRegister.classList.add("active");
  tabLogin.classList.remove("active");
  registerFields.classList.remove("hidden");
  document.getElementById("auth-submit-btn").textContent = "Hesap Oluştur";
  authError.textContent = "";
});

authForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  authError.textContent = "";
  const email = document.getElementById("auth-email").value;
  const password = document.getElementById("auth-password").value;

  try {
    if (isRegisterMode) {
      const name = document.getElementById("reg-name").value;
      const surname = document.getElementById("reg-surname").value;
      if (!name.trim() || !surname.trim()) {
        authError.textContent = "Lütfen isim ve soyisim giriniz.";
        return;
      }
      await registerWithEmail(name, surname, email, password);
    } else {
      await loginWithEmail(email, password);
    }
  } catch (err) {
    authError.textContent = "İşlem başarısız: " + err.message;
  }
});

document.getElementById("google-login-btn").addEventListener("click", async () => {
  authError.textContent = "";
  try {
    await loginWithGoogle();
  } catch (err) {
    authError.textContent = "Google girişi başarısız: " + err.message;
  }
});

// 2. Oturum Durumu Dinleyicisi
onAuthStateChanged(auth, async (user) => {
  if (user) {
    currentUser = user;
    authScreen.classList.add("hidden");
    appShell.classList.remove("hidden");

    const userSnap = await getDoc(doc(db, "users", user.uid));
    userProfile = userSnap.exists() ? userSnap.data() : { fullName: user.displayName || "Yolcu" };
    document.getElementById("user-greeting").textContent = userProfile.fullName;

    listenUserTasks(user.uid);
  } else {
    currentUser = null;
    if (unsubscribeTasks) unsubscribeTasks();
    appShell.classList.add("hidden");
    authScreen.classList.remove("hidden");
  }
});

// 3. Firestore Vazifeleri Gerçek Zamanlı Dinle
function listenUserTasks(uid) {
  const q = query(collection(db, "users", uid, "tasks"), orderBy("createdAt", "asc"));
  unsubscribeTasks = onSnapshot(q, async (snapshot) => {
    tasks = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));

    // Kazanılan toplam XP puanını header'da güncelle
    const totalEarnedXp = tasks
      .filter((t) => t.completed)
      .reduce((sum, t) => sum + Number(t.xp || 0), 0);
    const headerXpEl = document.getElementById("header-total-xp");
    if (headerXpEl) {
      headerXpEl.textContent = `${totalEarnedXp} XP`;
    }

    // Gün sonu 5 XP kontrolü ve küre renklerini hesapla
    const latestStates = await evaluateDailyOrbs(uid, userProfile, tasks);
    userProfile.orbStates = latestStates;

    renderOrbitView(latestStates, tasks);
    renderChainView(tasks, openEditDrawer);
  });
}

// 4. Alt Navigation Bar Sekme Değişimi
document.querySelectorAll(".nav-item").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".nav-item").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".view-section").forEach((s) => s.classList.remove("active"));

    btn.classList.add("active");
    const targetId = btn.dataset.target;
    document.getElementById(targetId).classList.add("active");

    if (targetId === "view-chain") {
      requestAnimationFrame(() => drawChainConnections(tasks));
    }
  });
});

window.addEventListener("resize", () => drawChainConnections(tasks));

// 5. Yan Panel (Vazife Ekleme / Düzenleme / Alt Vazife)
const taskDrawer = document.getElementById("task-drawer");
const taskForm = document.getElementById("task-form");

function openNewTaskDrawer(parentTask = null) {
  selectedTaskForEdit = null;
  taskForm.reset();
  document.getElementById("task-id").value = "";
  document.getElementById("task-xp").value = 5;
  document.getElementById("add-subtask-btn").classList.add("hidden");
  document.getElementById("delete-task-btn").classList.add("hidden");

  const banner = document.getElementById("parent-info-banner");
  const catGroup = document.getElementById("category-select-group");

  if (parentTask) {
    document.getElementById("drawer-title").textContent = "Alt Vazife Ekle";
    document.getElementById("task-parent-id").value = parentTask.id;
    document.getElementById("task-category").value = parentTask.category;
    catGroup.classList.add("hidden");
    banner.textContent = `Üst Vazife: ${parentTask.title}`;
    banner.classList.remove("hidden");
  } else {
    document.getElementById("drawer-title").textContent = "Yeni Ana Vazife";
    document.getElementById("task-parent-id").value = "";
    catGroup.classList.remove("hidden");
    banner.classList.add("hidden");
  }

  taskDrawer.classList.remove("hidden");
}

function openEditDrawer(task) {
  selectedTaskForEdit = task;
  document.getElementById("drawer-title").textContent = "Vazifeyi Düzenle";
  document.getElementById("task-id").value = task.id;
  document.getElementById("task-parent-id").value = task.parentId || "";
  document.getElementById("task-category").value = task.category;
  document.getElementById("task-name").value = task.title;
  document.getElementById("task-xp").value = task.xp;
  document.getElementById("task-completed").checked = Boolean(task.completed);

  document.getElementById("category-select-group").classList.add("hidden");
  document.getElementById("parent-info-banner").classList.add("hidden");
  document.getElementById("delete-task-btn").classList.remove("hidden");

  // Sadece ana vazifelere alt vazife eklenebilir
  if (!task.parentId) {
    document.getElementById("add-subtask-btn").classList.remove("hidden");
  } else {
    document.getElementById("add-subtask-btn").classList.add("hidden");
  }

  taskDrawer.classList.remove("hidden");
}

function closeDrawer() {
  taskDrawer.classList.add("hidden");
}

document.getElementById("open-new-task-btn").addEventListener("click", () => openNewTaskDrawer(null));
document.getElementById("close-drawer-btn").addEventListener("click", closeDrawer);
document.getElementById("drawer-backdrop").addEventListener("click", closeDrawer);

document.getElementById("add-subtask-btn").addEventListener("click", () => {
  if (selectedTaskForEdit) {
    openNewTaskDrawer(selectedTaskForEdit);
  }
});

// Vazife Kaydetme (Yeni veya Güncelleme)
taskForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser) return;

  const id = document.getElementById("task-id").value;
  const parentId = document.getElementById("task-parent-id").value || null;
  const category = document.getElementById("task-category").value;
  const title = document.getElementById("task-name").value.trim();
  const xp = Number(document.getElementById("task-xp").value) || 5;
  const completed = document.getElementById("task-completed").checked;

  const tasksCol = collection(db, "users", currentUser.uid, "tasks");

  if (id) {
    const taskRef = doc(db, "users", currentUser.uid, "tasks", id);
    await updateDoc(taskRef, {
      title,
      xp,
      completed,
      completedAt: completed ? (selectedTaskForEdit?.completedAt || new Date().toISOString()) : null
    });
  } else {
    await addDoc(tasksCol, {
      title,
      category,
      xp,
      parentId,
      completed,
      completedAt: completed ? new Date().toISOString() : null,
      createdAt: new Date().toISOString()
    });
  }

  closeDrawer();
});

// Vazife Silme (Varsa alt vazifelerini de temizler)
document.getElementById("delete-task-btn").addEventListener("click", async () => {
  const id = document.getElementById("task-id").value;
  if (!id || !currentUser) return;

  const childTasks = tasks.filter((t) => t.parentId === id);
  for (const child of childTasks) {
    await deleteDoc(doc(db, "users", currentUser.uid, "tasks", child.id));
  }
  await deleteDoc(doc(db, "users", currentUser.uid, "tasks", id));
  closeDrawer();
});

// 6. Ayarlar & Uygulama Rehberi Modalı
const settingsModal = document.getElementById("settings-modal");
document.getElementById("open-settings-btn").addEventListener("click", () => {
  settingsModal.classList.remove("hidden");
});
document.getElementById("close-settings-btn").addEventListener("click", () => {
  settingsModal.classList.add("hidden");
});
document.getElementById("logout-btn").addEventListener("click", async () => {
  settingsModal.classList.add("hidden");
  await logoutUser();
});