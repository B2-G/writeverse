import { getFirestore, collection, query, orderBy, limit, getDocs } from "firebase/firestore";
import { app } from "./firebase-config.js";

const db = getFirestore(app);

export async function getNotifications(uid) {
  const alertsRef = collection(db, 'notifications', uid, 'alerts');
  const notificationsQuery = query(alertsRef, orderBy('createdAt', 'desc'), limit(5));
  const snapshot = await getDocs(notificationsQuery);
  return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
}
