import { cert, initializeApp, getApps, getApp } from "firebase-admin/app";

import serviceAccount from "../serviceAccountKey.json" with {type: 'json'};             // This is how json file is imported

// Reuse the app if it is already initialised (nodemon reloads / double import)
export const app = getApps().length
  ? getApp()
  : initializeApp({ credential: cert(serviceAccount) });
