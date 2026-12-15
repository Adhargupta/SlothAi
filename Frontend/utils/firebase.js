// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
import { getAuth, GoogleAuthProvider } from 'firebase/auth'
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: "slothai-89ea5.firebaseapp.com",
  projectId: "slothai-89ea5",
  storageBucket: "slothai-89ea5.firebasestorage.app",
  messagingSenderId: "329656915216",
  appId: "1:329656915216:web:0f998f97d508ebc720c195",
  measurementId: "G-K69RB0E5Z4"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);
export const auth=getAuth(app)
export const googleAuthProvider = new GoogleAuthProvider()