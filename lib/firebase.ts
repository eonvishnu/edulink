import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";
// 1. Add this import
import { getStorage } from "firebase/storage"; 

const firebaseConfig = {
  apiKey: "AIzaSyBBfXbol0qNNztPNaUmjoRLF2iCFerwFhk",
  authDomain: "eon-edulink.firebaseapp.com",
  databaseURL: "https://eon-edulink-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "eon-edulink",
  storageBucket: "eon-edulink.firebasestorage.app",
  messagingSenderId: "1008716070893",
  appId: "1:1008716070893:web:6a54230ec972005e6a31e4"
};

// Initialize Firebase
const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

// Initialize Services
const db = getFirestore(app);
const auth = getAuth(app);

// 2. Initialize and export Storage
const storage = getStorage(app); 

export { app, db, auth, storage };