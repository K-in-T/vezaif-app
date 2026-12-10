import { db } from "./firebase-config.js";
import { doc, updateDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { getTodayStr } from "./auth.js";

const DAILY_TARGET_XP = 5;

const STATE_LABELS = {
  0: "Parlak Yörünge (Günlük 5 XP dengeli)",
  1: "1. Gün Uyarı: Kehribar Sarısı",
  2: "2. Gün Uyarı: Kor Turuncusu",
  3: "3. Gün Uyarı: Kızıl Cüce",
  4: "4+ Gün Uyarı: Sönmüş Yıldız (Siyah)"
};

function daysBetween(dateStr1, dateStr2) {
  const d1 = new Date(dateStr1 + "T00:00:00");
  const d2 = new Date(dateStr2 + "T00:00:00");
  return Math.max(0, Math.floor((d2 - d1) / (1000 * 60 * 60 * 24)));
}

function isSameDay(isoDate, targetDateStr) {
  if (!isoDate) return false;
  const d = new Date(isoDate);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}` === targetDateStr;
}

function formatShortDate(isoString) {
  if (!isoString) return "";
  const d = new Date(isoString);
  return d.toLocaleDateString("tr-TR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  });
}

// Gün sonu 5 XP kontrolü ve renk soğuma güncellemesi
export async function evaluateDailyOrbs(uid, userData, allTasks) {
  const today = getTodayStr();
  const lastDate = userData.lastEvaluatedDate || today;
  const missedDays = daysBetween(lastDate, today);

  const states = { ...(userData.orbStates || { kalp: 0, akil: 0, ruh: 0 }) };
  let changed = false;

  if (missedDays > 0) {
    ["kalp", "akil", "ruh"].forEach((cat) => {
      const lastDayXp = allTasks
        .filter((t) => t.category === cat && t.completed && isSameDay(t.completedAt, lastDate))
        .reduce((sum, t) => sum + Number(t.xp || 0), 0);

      if (lastDayXp < DAILY_TARGET_XP) {
        states[cat] = Math.min(4, (states[cat] || 0) + missedDays);
      } else {
        states[cat] = 0;
      }
    });
    changed = true;
  }

  ["kalp", "akil", "ruh"].forEach((cat) => {
    const todayXp = allTasks
      .filter((t) => t.category === cat && t.completed && isSameDay(t.completedAt, today))
      .reduce((sum, t) => sum + Number(t.xp || 0), 0);

    if (todayXp >= DAILY_TARGET_XP && states[cat] !== 0) {
      states[cat] = 0;
      changed = true;
    }
  });

  if (changed) {
    const userRef = doc(db, "users", uid);
    await updateDoc(userRef, {
      orbStates: states,
      lastEvaluatedDate: today
    });
  }

  return states;
}

// Haritayı ve etraftaki 3 Pop-up Paneli Render Et
export function renderOrbitView(orbStates, allTasks) {
  const today = getTodayStr();

  ["kalp", "akil", "ruh"].forEach((cat) => {
    const stateCode = orbStates[cat] || 0;
    const orbEl = document.getElementById(`orb-${cat}`);
    if (orbEl) {
      orbEl.classList.remove("state-0", "state-1", "state-2", "state-3", "state-4");
      orbEl.classList.add(`state-${stateCode}`);
    }

    const todayXp = allTasks
      .filter((t) => t.category === cat && t.completed && isSameDay(t.completedAt, today))
      .reduce((sum, t) => sum + Number(t.xp || 0), 0);

    const badgeEl = document.getElementById(`xp-badge-${cat}`);
    if (badgeEl) {
      badgeEl.textContent = `${todayXp} / ${DAILY_TARGET_XP} XP`;
    }

    const infoEl = document.getElementById(`info-${cat}`);
    if (infoEl) {
      const remaining = Math.max(0, DAILY_TARGET_XP - todayXp);
      const goalText = remaining === 0 ? "Bugünkü 5 XP hedefi tamamlandı." : `Hedefe ${remaining} XP kaldı.`;
      infoEl.textContent = `${STATE_LABELS[stateCode]} • ${goalText}`;
    }

    const rootTasks = allTasks.filter((t) => t.category === cat && !t.parentId);
    const listEl = document.getElementById(`list-${cat}`);
    if (!listEl) return;

    if (rootTasks.length === 0) {
      listEl.innerHTML = `<div style="color:var(--text-muted);font-size:0.8rem;padding:8px;">Henüz ana vazife eklenmedi.</div>`;
      return;
    }

    listEl.innerHTML = rootTasks
      .map((t) => {
        const dateBadge = t.completed && t.completedAt
          ? `<span class="map-task-date">✓ ${formatShortDate(t.completedAt)}</span>`
          : `<span style="font-size:0.72rem;color:var(--text-muted);">Bekliyor</span>`;

        return `
          <div class="map-task-item ${t.completed ? "done" : ""}">
            <div class="map-task-info">
              <span class="map-task-title">${escapeHtml(t.title)}</span>
              ${dateBadge}
            </div>
            <span class="map-task-xp">+${t.xp} XP</span>
          </div>
        `;
      })
      .join("");
  });
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (m) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[m]));
}