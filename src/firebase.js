import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyCJyIdBGnRlK1el_bzY-Ho_y5gi7GcwZWg",
  authDomain: "xutexpenses.firebaseapp.com",
  projectId: "xutexpenses",
  storageBucket: "xutexpenses.firebasestorage.app",
  messagingSenderId: "930706831944",
  appId: "1:930706831944:web:fa9d5399cf3b15e7af767d"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

export { app, auth, db };
