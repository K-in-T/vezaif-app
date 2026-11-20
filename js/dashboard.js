import { state, saveUserData, getTodayString, showNotification } from './state.js';
import { db } from '../firebase-config.js';

const { doc, updateDoc } = window.firebaseModules;

const FIXED_THREE_STEP_PHASES = [
    'tohum1', 'tohum2', 'tohum3',
    'filiz1', 'filiz2', 'filiz3',
    'fide1',  'fide2',  'fide3',
    'cicek1', 'cicek2', 'cicek3'
];

const CATEGORY_OPTIONS = [
    "Kur'ân-ı Kerim",
    "Risale-i Nur Mütalaası",
    "Ezber Çalışması",
    "Yazı Çalışması",
    "Okunacak Kitaplar",
    "Mütalaa Verme Çalışması",
    "Özel"
];

function getPhaseLevelIndex(phase) {
    if (!phase) return 0;

    const fixedIdx = FIXED_THREE_STEP_PHASES.indexOf(phase);
    if (fixedIdx !== -1) return fixedIdx;

    if (phase.startsWith('meyve')) {
        const num = parseInt(phase.replace('meyve', ''), 10);
        if (!Number.isNaN(num) && num >= 1) {
            return FIXED_THREE_STEP_PHASES.length + (num - 1);
        }
        return FIXED_THREE_STEP_PHASES.length;
    }

    return 0;
}

function getPhaseString(index) {
    const safeIndex = Math.max(0, Number.isFinite(index) ? Math.floor(index) : 0);

    if (safeIndex < FIXED_THREE_STEP_PHASES.length) {
        return FIXED_THREE_STEP_PHASES[safeIndex];
    }

    const meyveStep = safeIndex - FIXED_THREE_STEP_PHASES.length + 1;
    return `meyve${meyveStep}`;
}

export function getTreePhaseDisplay(phase) {
    const normalized = phase || 'tohum1';
    const idx = getPhaseLevelIndex(normalized);
    const stepInGroup = (idx % 3) + 1;

    if (normalized.startsWith('tohum')) {
        return {
            icon: '🌰',
            title: `Tohum Fazı ${stepInGroup}`,
            desc: 'İlim yolculuğunun ilk adımları, toprak altındaki hazırlık (3 aşama).'
        };
    }
    if (normalized.startsWith('filiz')) {
        return {
            icon: '🌱',
            title: `Filiz Fazı ${stepInGroup}`,
            desc: 'İstikrarla birlikte ilim fidanı topraktan baş gösteriyor (3 aşama).'
        };
    }
    if (normalized.startsWith('fide')) {
        return {
            icon: '🌿',
            title: `Fide Fazı ${stepInGroup}`,
            desc: 'Kökler sağlamlaşıyor, fidan boy atmaya başladı (3 aşama).'
        };
    }
    if (normalized.startsWith('cicek')) {
        return {
            icon: '🌸',
            title: `Çiçek Fazı ${stepInGroup}`,
            desc: 'Gayretler meyve vermeye başladı, manevi manzaralar açılıyor (3 aşama).'
        };
    }
    if (normalized.startsWith('meyve')) {
        const meyveNo = Math.max(1, idx - FIXED_THREE_STEP_PHASES.length + 1);
        return {
            icon: '🍎',
            title: `Meyve Fazı ${meyveNo}`,
            desc: `Olgunluk ve istikrar meyvesi — ${meyveNo}. meyve aşaması.`
        };
    }

    return {
        icon: '🌳',
        title: 'İlim Ağacı',
        desc: 'Gelişimi sürdürün.'
    };
}

function isKuranTask(task) {
    return task.category === "Kur'an" || task.category === "Kur'ân-ı Kerim";
}

function isMutalaaTask(task) {
    return (
        task.category === "Mütalaa" ||
        task.category === "Risale-i Nur Mütalaası" ||
        task.category === "Arapça"
    );
}

function isYaziTask(task) {
    return (
        task.category === "Yazı" ||
        task.category === "Yazı Çalışması" ||
        task.category === "Osmanlıca"
    );
}

// GÜN KONTROLÜ: Seri ve Faz Güncellemesi
export async function processDailyCheck() {
    const today = getTodayString();

    if (state.lastCheckDate && state.lastCheckDate !== today) {
        const tasks = state.tasks || [];
        const checkDateToRecord = state.lastCheckDate || today;

        const completedTasks = tasks.filter(t => t.completed);
        const uncompletedTasks = tasks.filter(t => !t.completed);

        const hasKuran = completedTasks.some(isKuranTask);
        const hasMutalaa = completedTasks.some(isMutalaaTask);
        const hasYazi = completedTasks.some(isYaziTask);

        // 3 asıl vazifenin her birinden en az bir tane yapılmış mı?
        const coreCategoriesMet = hasKuran && hasMutalaa && hasYazi;

        // 3 asıl vazife dışında ek vazife yapılmış mı?
        const extraCompletedTasks = completedTasks.filter(
            t => !isKuranTask(t) && !isMutalaaTask(t) && !isYaziTask(t)
        );
        const hasExtraTask = extraCompletedTasks.length > 0 || completedTasks.length > 3;

        let currentIndex = getPhaseLevelIndex(state.treePhase || 'tohum1');

        if (coreCategoriesMet) {
            // 3 asıl vazife yapılmışsa seri her durumda +1 atlar
            state.streak = (state.streak || 0) + 1;

            // Ek vazife de yapılmışsa faz atlar, yapılmamışsa faz korunur
            if (hasExtraTask) {
                currentIndex += 1;
            }
        } else {
            // 3 asıl vazifeden biri dahi aksatılmışsa seri sıfırlanır ve faz 1 kademe düşer
            state.streak = 0;
            currentIndex = Math.max(0, currentIndex - 1);
        }

        state.treePhase = getPhaseString(currentIndex);

        if (!state.completedHistory) state.completedHistory = [];

        completedTasks.forEach(task => {
            state.completedHistory.push({
                ...task,
                completed: true,
                completedAt: checkDateToRecord
            });
        });

        uncompletedTasks.forEach(task => {
            state.completedHistory.push({
                ...task,
                completed: false,
                completedAt: checkDateToRecord
            });
        });

        state.tasks = [];
        state.lastCheckDate = today;

        await saveUserData();
    } else if (!state.lastCheckDate) {
        state.lastCheckDate = today;
    }
}

window.testSimulateMidnight = async function() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    state.lastCheckDate = d.toISOString().split('T')[0];

    await processDailyCheck();
    showNotification("🌙 Test: Gün kontrolü yapıldı, seri, faz ve arşiv güncellendi!", "success");
    window.render();
};

export function renderDashboard() {
    const treeInfo = getTreePhaseDisplay(state.treePhase || 'tohum1');

    const activeTasks = (state.tasks || []).filter(task => {
        const isDeletedInArray = state.deletedTaskIds && state.deletedTaskIds.includes(task.id);
        return !isDeletedInArray;
    });

    return `
        <div class="max-w-3xl mx-auto space-y-6 animate-fadeIn pb-12">
            <div class="bg-white border-2 border-stone-200 border-b-4 border-b-stone-300 rounded-3xl p-6 flex flex-col md:flex-row items-center justify-between gap-4 shadow-sm">
                <div class="flex items-center gap-4 w-full md:w-auto">
                    <div class="w-14 h-14 rounded-2xl bg-emerald-100 border-2 border-emerald-300 border-b-4 border-b-emerald-400 flex items-center justify-center text-3xl shadow-sm shrink-0">
                        ${treeInfo.icon}
                    </div>
                    <div>
                        <h3 class="text-base font-black text-slate-800 mt-0.5">${treeInfo.title}</h3>
                        <p class="text-[11px] text-slate-500 font-medium">${treeInfo.desc}</p>
                    </div>
                </div>

                <div class="flex items-center justify-between md:justify-end gap-3 w-full md:w-auto border-t md:border-t-0 pt-3 md:pt-0 border-stone-100">
                    <div class="bg-amber-50 border-2 border-amber-200 border-b-3 border-b-amber-300 px-4 py-2 rounded-2xl flex items-center gap-2.5 shadow-sm">
                        <span class="text-xl">🔥</span>
                        <div>
                            <div class="text-[9px] font-extrabold uppercase text-amber-700 leading-none">Seri:</div>
                            <div class="text-sm font-black text-amber-600 leading-none mt-1">${state.streak || 0} Gün</div>
                        </div>
                    </div>

                    <button onclick="togglePhaseModal()" class="w-10 h-10 rounded-2xl bg-sky-50 hover:bg-sky-100 text-sky-700 border-2 border-sky-200 border-b-3 border-b-sky-300 flex items-center justify-center text-sm font-black transition-all shadow-sm active:translate-y-0.5 shrink-0" title="Faz Aşamaları">
                        ℹ️
                    </button>
                </div>
            </div>

            ${window.showPhaseModal ? `
                <div class="bg-sky-50 border-2 border-sky-300 border-b-4 border-b-sky-400 rounded-3xl p-6 space-y-3 text-xs text-sky-900 animate-fadeIn shadow-sm">
                    <div class="flex justify-between items-center font-black border-b-2 border-sky-200 pb-2">
                        <span class="text-sm">🌳 İlim Ağacı Faz Basamakları (3'er Aşama)</span>
                    </div>
                    <ul class="space-y-2 pl-4 list-disc font-medium">
                        <li><strong>Tohum Fazı (1, 2, 3):</strong> Başlangıç ve hazırlık aşamaları.</li>
                        <li><strong>Filiz Fazı (1, 2, 3):</strong> İlk filizlenme ve istikrar aşamaları.</li>
                        <li><strong>Fide Fazı (1, 2, 3):</strong> Kökleşme ve gelişme aşamaları.</li>
                        <li><strong>Çiçek Fazı (1, 2, 3):</strong> Açılım ve verimlilik aşamaları.</li>
                        <li><strong>Meyve Fazı (1, 2, 3...):</strong> 3'le sınırlı kalmadan seri gibi devam eden meyve aşamaları.</li>
                    </ul>
                </div>
            ` : ''}

            <div class="bg-white border-2 border-stone-200 border-b-4 border-b-stone-300 rounded-3xl p-6 md:p-8 space-y-6 shadow-sm">
                <div class="flex justify-between items-center flex-wrap gap-4">
                    <div>
                        <h3 class="text-lg font-black text-slate-800">📋 Günün Vazifeleri</h3>
                        <p class="text-xs text-slate-500 font-medium">"İki günü eşit olan ziyandadır."</p>
                    </div>
                    <div class="flex items-center gap-2">
                        <button onclick="switchTab('müfredat')" class="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-amber-950 border-2 border-amber-500 border-b-4 border-b-amber-600 rounded-2xl text-xs font-black transition-all active:translate-y-0.5 shadow-sm flex items-center gap-1.5">
                            <span>📖</span> Kur Listesi
                        </button>
                    </div>
                </div>

                <div class="space-y-3.5">
                    ${activeTasks.length > 0 ? activeTasks.map(task => {
                        const isCustom = String(task.id).startsWith('custom_');
                        return `
                            <div class="p-4 md:p-5 rounded-2xl ${task.completed ? 'bg-emerald-50/80 border-2 border-emerald-300 border-b-4 border-b-emerald-400' : 'bg-stone-50 border-2 border-stone-200 border-b-4 border-b-stone-300'} transition-all flex items-center justify-between gap-4">
                                <div class="flex items-center gap-4">
                                    <input type="checkbox" ${task.completed ? 'checked' : ''} onchange="toggleTaskComplete('${task.id}')" class="w-6 h-6 accent-emerald-500 cursor-pointer">
                                    <div>
                                        <h4 class="font-bold text-sm text-slate-800 ${task.completed ? 'line-through text-slate-400' : ''}">${task.title}</h4>
                                        <span class="text-[10px] font-extrabold px-2 py-0.5 rounded bg-stone-200 text-stone-700">${task.category}</span>
                                    </div>
                                </div>
                                <div class="flex items-center gap-1">
                                    ${isCustom ? `<button onclick="openEditTaskModal('${task.id}')" class="text-stone-400 hover:text-sky-600 text-xs font-black p-1.5" title="Düzenle">✏️</button>` : ''}
                                    <button onclick="deleteTask('${task.id}')" class="text-stone-400 hover:text-rose-600 text-xs font-black p-1.5" title="Sil">🗑️</button>
                                </div>
                            </div>
                        `;
                    }).join('') : '<p class="text-center py-6 text-slate-400 text-xs">Vazife bulunmuyor. Kur listesinden ekleyebilirsiniz.</p>'}
                </div>
            </div>
        </div>

        ${window.editingTask ? `
            <div class="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn">
                <div class="bg-white border-2 border-stone-200 border-b-4 border-b-stone-300 rounded-3xl p-6 w-full max-w-md space-y-4 shadow-xl">
                    <div class="flex justify-between items-center border-b-2 border-stone-100 pb-3">
                        <h4 class="text-sm font-black text-slate-800">✏️ Vazifeyi Düzenle</h4>
                        <button onclick="closeEditTaskModal()" class="text-stone-400 hover:text-rose-600 font-black text-sm">✕</button>
                    </div>
                    <div class="space-y-3">
                        <div>
                            <label class="block text-[10px] font-black uppercase text-stone-500 mb-1">Vazife Başlığı</label>
                            <input type="text" id="edit-task-title" value="${window.editingTask.title}" class="w-full bg-stone-50 border-2 border-stone-200 rounded-2xl px-4 py-2.5 text-xs text-slate-800 font-medium focus:outline-none focus:border-emerald-500">
                        </div>
                        <div>
                            <label class="block text-[10px] font-black uppercase text-stone-500 mb-1">Kategori / Alan</label>
                            <select id="edit-task-category" class="w-full bg-stone-50 border-2 border-stone-200 rounded-2xl px-3 py-2.5 text-xs text-slate-700 font-bold focus:outline-none focus:border-emerald-500">
                                ${CATEGORY_OPTIONS.map(cat => `<option value="${cat}" ${window.editingTask.category === cat ? 'selected' : ''}>${cat}</option>`).join('')}
                            </select>
                        </div>
                    </div>
                    <div class="flex gap-2 pt-2">
                        <button onclick="saveEditedTask()" class="flex-1 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-white font-black rounded-2xl text-xs border-2 border-emerald-600 border-b-4 border-b-emerald-700 shadow-sm active:translate-y-0.5 transition-all">
                            Kaydet
                        </button>
                        <button onclick="closeEditTaskModal()" class="px-4 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 font-black rounded-2xl text-xs border-2 border-stone-200 border-b-4 border-b-stone-300">
                            İptal
                        </button>
                    </div>
                </div>
            </div>
        ` : ''}
    `;
}

window.togglePhaseModal = function() {
    window.showPhaseModal = !window.showPhaseModal;
    window.render();
};

window.toggleTaskComplete = async function(taskId) {
    if (!taskId) return;

    state.tasks = state.tasks.map(t => {
        if (String(t.id) === String(taskId)) {
            return { ...t, completed: !t.completed };
        }
        return t;
    });

    await saveUserData();
    window.render();
};

window.deleteTask = async function(taskId) {
    if (!taskId) return;

    state.tasks = (state.tasks || []).filter(t => String(t.id) !== String(taskId));

    if (!String(taskId).startsWith('custom_')) {
        if (!state.deletedTaskIds) state.deletedTaskIds = [];
        if (!state.deletedTaskIds.includes(taskId)) {
            state.deletedTaskIds.push(taskId);
        }
    }

    try {
        if (state.user) {
            const userRef = doc(db, "users", state.user.uid);
            await updateDoc(userRef, {
                tasks: state.tasks,
                deletedTaskIds: state.deletedTaskIds || []
            });
        }

        showNotification("Vazife silindi.", "success");
        window.render();
    } catch (err) {
        console.error("Vazife silinirken hata:", err);
        showNotification("Vazife silindi.", "success");
        window.render();
    }
};

window.openEditTaskModal = function(taskId) {
    const task = (state.tasks || []).find(t => String(t.id) === String(taskId));
    if (task) {
        window.editingTask = { ...task };
        window.render();
    }
};

window.closeEditTaskModal = function() {
    window.editingTask = null;
    window.render();
};

window.saveEditedTask = async function() {
    if (!window.editingTask) return;

    const titleInput = document.getElementById('edit-task-title');
    const categorySelect = document.getElementById('edit-task-category');

    const newTitle = titleInput ? titleInput.value.trim() : '';
    const newCategory = categorySelect ? categorySelect.value : 'Özel';

    if (!newTitle) {
        showNotification("Vazife başlığı boş olamaz.", "error");
        return;
    }

    state.tasks = state.tasks.map(t => {
        if (String(t.id) === String(window.editingTask.id)) {
            return { ...t, title: newTitle, category: newCategory };
        }
        return t;
    });

    try {
        if (state.user) {
            const userRef = doc(db, "users", state.user.uid);
            await updateDoc(userRef, {
                tasks: state.tasks
            });
        }

        window.editingTask = null;
        showNotification("Vazife güncellendi.", "success");
        window.render();
    } catch (err) {
        console.error("Vazife güncellenirken hata:", err);
        showNotification("Güncellenirken hata oluştu.", "error");
    }
};