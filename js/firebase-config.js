import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// Terak projenin Firebase yapılandırma bilgilerini buraya yapıştır:
const firebaseConfig = {
  apiKey: "AIzaSyCiC9OL32uVZgDGoWFV98ny0tR5YS1X0SA",
  authDomain: "webapp-vezaif.firebaseapp.com",
  projectId: "webapp-vezaif",
  storageBucket: "webapp-vezaif.firebasestorage.app",
  messagingSenderId: "193300165429",
  appId: "1:193300165429:web:0c60f9b65139617535127c",
  measurementId: "G-007QWEY07K"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
export const db = getFirestore(app);