import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";
import { getStorage } from "firebase/storage";
import { getDatabase } from "firebase/database";
import { getFunctions } from "firebase/functions";


const firebaseConfig = {
  apiKey: "AIzaSyBBfXbol0qNNztPNaUmjoRLF2iCFerwFhk",
  authDomain: "eon-edulink.firebaseapp.com",
  databaseURL: "https://eon-edulink-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "eon-edulink",
  storageBucket: "eon-edulink.firebasestorage.app",
  messagingSenderId: "1008716070893",
  appId: "1:1008716070893:web:6a54230ec972005e6a31e4"
};

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

// Initialize Services
const db = getFirestore(app);
const auth = getAuth(app);
const storage = getStorage(app);
const rtdb = getDatabase(app);
const functions = getFunctions(app, "asia-south1");

// Export everything
export {
  app,
  db,
  auth,
  storage,
  rtdb,
  functions,
};