import { auth, googleProvider, db } from "./firebase-config.js";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

export function getTodayStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export async function ensureUserProfile(user, extraName = null) {
  const userRef = doc(db, "users", user.uid);
  const snap = await getDoc(userRef);

  if (!snap.exists()) {
    const fullName = extraName || user.displayName || "Yolcu";
    await setDoc(userRef, {
      fullName,
      email: user.email,
      lastEvaluatedDate: getTodayStr(),
      orbStates: {
        kalp: 0, // 0: Parlak, 1: Sarı, 2: Turuncu, 3: Kırmızı, 4: Siyah
        akil: 0,
        ruh: 0
      },
      createdAt: new Date().toISOString()
    });
  }
}

export async function registerWithEmail(name, surname, email, password) {
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  const fullName = `${name.trim()} ${surname.trim()}`.trim();
  await updateProfile(cred.user, { displayName: fullName });
  await ensureUserProfile(cred.user, fullName);
  return cred.user;
}

export async function loginWithEmail(email, password) {
  const cred = await signInWithEmailAndPassword(auth, email, password);
  await ensureUserProfile(cred.user);
  return cred.user;
}

export async function loginWithGoogle() {
  const cred = await signInWithPopup(auth, googleProvider);
  await ensureUserProfile(cred.user);
  return cred.user;
}

export async function logoutUser() {
  await signOut(auth);
}