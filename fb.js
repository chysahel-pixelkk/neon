import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, signInAnonymously, signInWithPopup, GoogleAuthProvider, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, collection, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, query, where, serverTimestamp, Timestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig } from "./config.js";

// admin আর student এর login আলাদা রাখতে আলাদা app instance
export function connect(name) {
  const app = initializeApp(firebaseConfig, name);
  const auth = getAuth(app), db = getFirestore(app);
  const ref = p => doc(db, p);
  const rows = s => s.docs.map(d => ({ id: d.id, ...d.data() }));
  return {
    get: async p => { const s = await getDoc(ref(p)); return s.exists() ? { id: s.id, ...s.data() } : null; },
    list: async (p, field, value) => rows(await getDocs(field ? query(collection(db, p), where(field, "==", value)) : collection(db, p))),
    set: (p, d) => setDoc(ref(p), d),
    add: async (p, d) => (await addDoc(collection(db, p), d)).id,
    update: (p, d) => updateDoc(ref(p), d),
    del: p => deleteDoc(ref(p)),
    now: () => serverTimestamp(),
    time: ms => Timestamp.fromMillis(ms),
    anon: () => new Promise((ok, no) => {
      const off = onAuthStateChanged(auth, async u => {
        off();
        try { ok(u || (await signInAnonymously(auth)).user); } catch (e) { no(e); }
      });
    }),
    watch: cb => onAuthStateChanged(auth, cb),
    google: () => signInWithPopup(auth, new GoogleAuthProvider()),
    logout: () => signOut(auth)
  };
}
