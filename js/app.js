import { auth, db } from '../firebase-config.js';
const {
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    signOut,
    onAuthStateChanged,
    signInWithPopup,
    GoogleAuthProvider
} = window.firebaseModules;
const { doc, setDoc, getDoc } = window.firebaseModules;

import { state, loadUserData, showNotification, loadStudents } from './state.js';
import { renderDashboard, processDailyCheck } from './dashboard.js';
import { renderCurriculumTab } from './mufredat.js';
import { renderJournalTab } from './gunluk.js';
import { renderAwards } from './kazanimlar_3.js';
import { renderSupervisor } from './sorumlu.js';
import { renderSettings } from './ayarlar.js';

function renderLoginScreen() {
    return `
        <div class="flex items-center justify-center w-full h-screen bg-stone-100 p-4">
            <div class="bg-white border-2 border-stone-200 border-b-4 border-b-stone-300 p-8 rounded-3xl w-full max-w-md space-y-6 shadow-md">
                <div class="text-center space-y-2">
                    <div class="inline-block p-4 bg-emerald-100 border-2 border-emerald-300 border-b-4 border-b-emerald-400 rounded-2xl text-emerald-600 text-3xl mb-2 shadow-sm">🏠</div>
                    <h2 class="text-2xl font-black text-slate-800">Manevi Gelişim Programı</h2>
                    <p class="text-xs text-slate-500 font-medium">Devam etmek için bilgilerinizi girin</p>
                </div>
                <form onsubmit="handleAuth(event)" class="space-y-4">
                    <div id="name-field-container" class="hidden">
                        <label class="block text-xs font-black text-slate-700 mb-1 uppercase tracking-wider">Ad Soyad</label>
                        <input type="text" id="login-name" placeholder="Abdullah Yılmaz" class="w-full bg-stone-50 border-2 border-stone-200 rounded-2xl px-4 py-3 text-slate-800 text-sm focus:outline-none focus:border-emerald-500 font-medium">
                    </div>
                    <div>
                        <label class="block text-xs font-black text-slate-700 mb-1 uppercase tracking-wider">E-posta Adresi</label>
                        <input type="email" id="login-email" required placeholder="ornek@mail.com" class="w-full bg-stone-50 border-2 border-stone-200 rounded-2xl px-4 py-3 text-slate-800 text-sm focus:outline-none focus:border-emerald-500 font-medium">
                    </div>
                    <div>
                        <label class="block text-xs font-black text-slate-700 mb-1 uppercase tracking-wider">Şifre</label>
                        <input type="password" id="login-password" required placeholder="••••••••" class="w-full bg-stone-50 border-2 border-stone-200 rounded-2xl px-4 py-3 text-slate-800 text-sm focus:outline-none focus:border-emerald-500 font-medium">
                    </div>

                    <div id="referral-field-container" class="hidden">
                        <label class="block text-xs font-bold text-slate-700 mb-1">Referans Kodu (Varsa)</label>
                        <input type="text" id="signup-referral" placeholder="Örn: A1B2C3" class="w-full bg-stone-50 border-2 border-stone-200 rounded-2xl px-4 py-2.5 text-xs font-medium focus:outline-none focus:border-emerald-500 uppercase">
                    </div>

                    <button type="submit" id="auth-submit-btn" class="w-full py-3.5 bg-emerald-500 hover:bg-emerald-400 text-white font-black border-2 border-emerald-600 border-b-4 border-b-emerald-700 rounded-2xl text-sm transition-all shadow-md active:translate-y-0.5">Giriş Yap</button>
                </form>

                <div class="relative flex items-center py-1">
                    <div class="flex-grow border-t border-stone-200"></div>
                    <span class="mx-3 text-[11px] font-bold uppercase text-slate-400">veya</span>
                    <div class="flex-grow border-t border-stone-200"></div>
                </div>

                <button type="button" onclick="handleGoogleSignIn()" id="google-signin-btn" class="w-full py-3 bg-white hover:bg-stone-50 text-slate-700 font-black border-2 border-stone-200 border-b-4 border-b-stone-300 rounded-2xl text-xs transition-all shadow-sm active:translate-y-0.5 flex items-center justify-center gap-2.5">
                    <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                        <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.54-1.14 2.85-2.4 3.72v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.72z"/>
                        <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"/>
                        <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"/>
                        <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"/>
                    </svg>
                    <span>Google ile Giriş Yap</span>
                </button>

                <div class="text-center pt-1">
                    <button type="button" onclick="toggleAuthMode()" class="text-xs font-bold text-emerald-700 hover:underline">
                        Hesabınız yok mu? <span id="auth-mode-text" class="underline font-black">Kayıt Olun</span>
                    </button>
                </div>
            </div>
        </div>
    `;
}

window.isRegisterMode = false;
window.toggleAuthMode = function() {
    window.isRegisterMode = !window.isRegisterMode;
    const nameContainer = document.getElementById('name-field-container');
    const referralContainer = document.getElementById('referral-field-container');
    const submitBtn = document.getElementById('auth-submit-btn');
    const modeText = document.getElementById('auth-mode-text');
    const nameInput = document.getElementById('login-name');

    if (window.isRegisterMode) {
        nameContainer.classList.remove('hidden');
        referralContainer.classList.remove('hidden');
        nameInput.required = true;
        submitBtn.textContent = "Kayıt Ol";
        modeText.textContent = "Giriş Yap";
    } else {
        nameContainer.classList.add('hidden');
        referralContainer.classList.add('hidden');
        nameInput.required = false;
        submitBtn.textContent = "Giriş Yap";
        modeText.textContent = "Kayıt Ol";
    }
};

export function render() {
    const mainElement = document.querySelector('main');
    const currentScrollTop = mainElement ? mainElement.scrollTop : 0;
    const app = document.getElementById('app');

    if (!state.user) {
        app.innerHTML = renderLoginScreen();
        return;
    }

    const isSorumlu = state.role === 'sorumlu';

    app.innerHTML = `
        <div class="w-full h-screen flex flex-col bg-stone-100 text-slate-800 overflow-hidden font-sans">
            <main class="w-full flex-1 overflow-y-auto p-4 md:p-8 pb-28 pt-6 bg-stone-100">
                ${state.activeTab === 'dashboard' ? renderDashboard() : ''}
                ${state.activeTab === 'kazanimlar' ? renderAwards() : ''}
                ${state.activeTab === 'müfredat' ? renderCurriculumTab() : ''}
                ${state.activeTab === 'sorumlu-paneli' && isSorumlu ? renderSupervisor() : ''}
                ${state.activeTab === 'günlük' ? renderJournalTab() : ''}
                ${state.activeTab === 'ayarlar' ? renderSettings() : ''}
            </main>

            <nav class="fixed bottom-0 left-0 right-0 z-50 bg-white/95 backdrop-blur-md border-t-2 border-stone-200 shadow-lg px-4 py-2">
                <div class="max-w-md mx-auto flex justify-around items-center">
                    <button onclick="switchTab('dashboard')" class="flex flex-col items-center gap-0.5 p-2 rounded-2xl ${state.activeTab === 'dashboard' ? 'text-emerald-600 font-black' : 'text-slate-400 font-bold'}">
                        <span class="text-xl">🌳</span><span class="text-[10px] uppercase font-black">Bitki</span>
                    </button>
                    <button onclick="switchTab('kazanimlar')" class="flex flex-col items-center gap-0.5 p-2 rounded-2xl ${state.activeTab === 'kazanimlar' ? 'text-emerald-600 font-black' : 'text-slate-400 font-bold'}">
                        <span class="text-xl">✅</span><span class="text-[10px] uppercase font-black">Kazanımlar</span>
                    </button>
                    <button onclick="switchTab('günlük')" class="flex flex-col items-center gap-0.5 p-2 rounded-2xl ${state.activeTab === 'günlük' ? 'text-emerald-600 font-black' : 'text-slate-400 font-bold'}">
                        <span class="text-xl">✒️</span><span class="text-[10px] uppercase font-black">Günlük</span>
                    </button>
                    ${isSorumlu ? `
                    <button onclick="switchTab('sorumlu-paneli')" class="flex flex-col items-center gap-0.5 p-2 rounded-2xl ${state.activeTab === 'sorumlu-paneli' ? 'text-emerald-600 font-black' : 'text-slate-400 font-bold'}">
                        <span class="text-xl">🛡️</span><span class="text-[10px] uppercase font-black">Sorumlu</span>
                    </button>` : ''}
                    <button onclick="switchTab('ayarlar')" class="flex flex-col items-center gap-0.5 p-2 rounded-2xl ${state.activeTab === 'ayarlar' ? 'text-emerald-600 font-black' : 'text-slate-400 font-bold'}">
                        <span class="text-xl">⚙️</span><span class="text-[10px] uppercase font-black">Ayarlar</span>
                    </button>
                </div>
            </nav>
        </div>
    `;

    const newMainElement = document.querySelector('main');
    if (newMainElement) newMainElement.scrollTop = currentScrollTop;
}

window.render = render;
window.switchTab = async function(tab) {
    state.activeTab = tab;
    if (tab === 'dashboard') {
        await processDailyCheck();
    } else if (tab === 'sorumlu-paneli' && state.role === 'sorumlu') {
        await loadStudents();
    }
    render();
};

function isValidEmail(email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
}

window.handleGoogleSignIn = async function() {
    try {
        if (!signInWithPopup || !GoogleAuthProvider) {
            showNotification("Google giriş modülü yüklenemedi.", "error");
            return;
        }

        const provider = new GoogleAuthProvider();
        const userCredential = await signInWithPopup(auth, provider);
        const user = userCredential.user;
        state.user = user;

        const userRef = doc(db, "users", user.uid);
        const userSnap = await getDoc(userRef);

        if (!userSnap.exists()) {
            const referralInput = document.getElementById('signup-referral');
            const referralCode = referralInput ? referralInput.value.trim().toUpperCase() : '';

            await setDoc(userRef, {
                email: user.email || '',
                fullName: user.displayName || '',
                role: "normal",
                referredBy: referralCode || null,
                treePhase: "tohum1",
                streak: 0,
                tasks: [],
                completedHistory: []
            }, { merge: true });
        } else if (user.displayName && !userSnap.data().fullName) {
            await setDoc(userRef, { fullName: user.displayName }, { merge: true });
        }

        await loadUserData(user.uid);
        await processDailyCheck();
        showNotification("Google ile giriş yapıldı!", "success");
        render();
    } catch (err) {
        console.error("Google Auth hatası:", err);
        if (err.code === 'auth/popup-closed-by-user') {
            showNotification("Google giriş penceresi kapatıldı.", "error");
        } else {
            showNotification("Google ile giriş yapılamadı.", "error");
        }
    }
};

window.handleAuth = async function(e) {
    e.preventDefault();
    const email = document.getElementById('login-email').value.trim();
    const pass = document.getElementById('login-password').value.trim();
    const nameInput = document.getElementById('login-name');
    const fullName = nameInput ? nameInput.value.trim() : '';
    const referralInput = document.getElementById('signup-referral');
    const referralCode = referralInput ? referralInput.value.trim().toUpperCase() : '';

    if (!isValidEmail(email)) {
        showNotification("Lütfen geçerli bir e-posta adresi girin (örn: isim@site.com)", "error");
        return;
    }

    try {
        if (window.isRegisterMode) {
            if (!fullName) {
                showNotification("Lütfen ad ve soyadınızı girin.", "error");
                return;
            }
            const userCredential = await createUserWithEmailAndPassword(auth, email, pass);
            const user = userCredential.user;

            await setDoc(doc(db, "users", user.uid), {
                email: email,
                fullName: fullName,
                role: "normal",
                referredBy: referralCode || null,
                treePhase: "tohum1",
                streak: 0,
                tasks: [],
                completedHistory: []
            }, { merge: true });

            await loadUserData(user.uid);
            showNotification("Hesabınız başarıyla oluşturuldu!", "success");
        } else {
            await signInWithEmailAndPassword(auth, email, pass);
            showNotification("Giriş yapıldı!", "success");
        }
    } catch (err) {
        console.error("Auth hatası:", err);
        showNotification("İşlem başarısız. Bilgilerinizi veya şifrenizi kontrol edin.", "error");
    }
};

onAuthStateChanged(auth, async (user) => {
    if (user) {
        state.user = user;
        await loadUserData(user.uid);
        await processDailyCheck();
    } else {
        state.user = null;
    }
    render();
});