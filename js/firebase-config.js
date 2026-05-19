// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyDZKgPh4zRAauBopfy_F2JBpOGTaE0gow4",
  authDomain: "writeverse-e2da0.firebaseapp.com",
  projectId: "writeverse-e2da0",
  storageBucket: "writeverse-e2da0.firebasestorage.app",
  messagingSenderId: "121664934951",
  appId: "1:121664934951:web:23dc0a24b73124e6456a02",
  measurementId: "G-ED3LGDP5K6"
};

// Initialize Firebase
export const app = initializeApp(firebaseConfig);
export const analytics = getAnalytics(app);