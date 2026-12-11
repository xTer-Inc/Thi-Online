import { initializeApp, deleteApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAnalytics } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-analytics.js";
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  sendPasswordResetEmail,
  updatePassword,
  EmailAuthProvider,
  reauthenticateWithCredential
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

export const firebaseConfig = {
  apiKey: "AIzaSyCeg4Opp1DwY9wKBryfUiW_E56HaQsyVrs",
  authDomain: "thi-online-22415.firebaseapp.com",
  projectId: "thi-online-22415",
  storageBucket: "thi-online-22415.firebasestorage.app",
  messagingSenderId: "775050779481",
  appId: "1:775050779481:web:5167ec0c4c5bc4b5a00a48",
  measurementId: "G-N5SJTNN6BR"
};

export const app = initializeApp(firebaseConfig);
let analytics = null;
try {
  analytics = getAnalytics(app);
} catch (e) {
  // Analytics may be blocked by adblockers
}

export const auth = getAuth(app);
export const db = getFirestore(app);

/**
 * Tạo tài khoản giáo viên từ trang Admin mà không làm đăng xuất Admin hiện tại
 * bằng cách khởi tạo một Secondary Firebase App tạm thời.
 */
export async function createTeacherAccountByAdmin({ fullName, dob, email, password, adminUid }) {
  const secondaryApp = initializeApp(firebaseConfig, "SecondaryTeacherCreator_" + Date.now());
  const secondaryAuth = getAuth(secondaryApp);
  try {
    const userCredential = await createUserWithEmailAndPassword(secondaryAuth, email, password);
    const teacherUid = userCredential.user.uid;

    await setDoc(doc(db, "users", teacherUid), {
      uid: teacherUid,
      fullName,
      dob,
      email,
      role: "teacher",
      mustChangePassword: true,
      createdBy: adminUid,
      createdAt: serverTimestamp()
    });

    await signOut(secondaryAuth);
    return teacherUid;
  } finally {
    await deleteApp(secondaryApp);
  }
}

export {
  analytics,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  sendPasswordResetEmail,
  updatePassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
  doc,
  setDoc,
  getDoc,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  serverTimestamp
};
