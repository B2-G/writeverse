import { getFirestore, collection, query, where, orderBy, limit, getDocs, doc, setDoc, addDoc, deleteDoc, serverTimestamp, updateDoc, increment, getDoc, startAfter, onSnapshot } from "firebase/firestore";
import { getStorage, ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { app } from "./firebase-config.js";

const db = getFirestore(app);
const storage = getStorage(app);

export async function getUserPosts(uid) {
  const postsQuery = query(
    collection(db, 'posts'),
    where('authorId', '==', uid),
    orderBy('createdAt', 'desc'),
    limit(10)
  );
  const snapshot = await getDocs(postsQuery);
  return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
}

function buildPostsQuery({ category = 'All', emotion = 'All Emotions', sortMode = 'newest', limitSize = 20, startAfterDoc = null } = {}) {
  const postsRef = collection(db, 'posts');
  let q = query(postsRef, where('published', '==', true));

  if (category && category !== 'All') {
    q = query(q, where('category', '==', category));
  }

  if (emotion && emotion !== 'All Emotions') {
    q = query(q, where('emotions', 'array-contains', emotion));
  }

  if (sortMode === 'trending') {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    q = query(q, where('createdAt', '>=', sevenDaysAgo), orderBy('likes', 'desc'), orderBy('createdAt', 'desc'));
  } else if (sortMode === 'most-liked') {
    q = query(q, orderBy('likes', 'desc'), orderBy('createdAt', 'desc'));
  } else {
    q = query(q, orderBy('createdAt', 'desc'));
  }

  if (startAfterDoc) {
    q = query(q, startAfter(startAfterDoc));
  }

  if (limitSize) {
    q = query(q, limit(limitSize));
  }

  return q;
}

export async function getAllPosts({ category = 'All', emotion = 'All Emotions', sortMode = 'newest', limitSize = 20, startAfter: startAfterDoc = null } = {}) {
  const q = buildPostsQuery({ category, emotion, sortMode, limitSize, startAfterDoc });
  const snapshot = await getDocs(q);
  const posts = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  return {
    posts,
    lastVisible: snapshot.docs[snapshot.docs.length - 1] || null
  };
}

export function searchPosts(posts, queryText) {
  const searchTerm = (queryText || '').trim().toLowerCase();
  if (!searchTerm) return posts;
  return posts.filter((post) => {
    const title = (post.title || '').toLowerCase();
    const author = (post.authorName || '').toLowerCase();
    return title.includes(searchTerm) || author.includes(searchTerm);
  });
}

export function subscribeToPosts({ category = 'All', emotion = 'All Emotions', sortMode = 'newest', limitSize = 20 } = {}, callback) {
  const q = buildPostsQuery({ category, emotion, sortMode, limitSize });
  return onSnapshot(q, (snapshot) => {
    const posts = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    callback(posts);
  });
}

export async function getPost(postId) {
  const postRef = doc(db, 'posts', postId);
  const snapshot = await getDoc(postRef);
  return snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null;
}

export async function getComments(postId) {
  const commentQuery = query(collection(db, 'posts', postId, 'comments'), orderBy('createdAt', 'asc'));
  const snapshot = await getDocs(commentQuery);
  return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
}

export async function getLikeState(postId, userId) {
  if (!userId) return false;
  const likeRef = doc(db, 'posts', postId, 'likes', userId);
  const snapshot = await getDoc(likeRef);
  return snapshot.exists();
}

export async function toggleLike(postId, userId) {
  if (!userId) {
    throw new Error('You must be signed in to like this post.');
  }

  const postRef = doc(db, 'posts', postId);
  const likeRef = doc(db, 'posts', postId, 'likes', userId);
  const likeSnapshot = await getDoc(likeRef);

  if (likeSnapshot.exists()) {
    await deleteDoc(likeRef);
    await updateDoc(postRef, { likes: increment(-1) });
    return false;
  }

  await setDoc(likeRef, {
    userId,
    createdAt: serverTimestamp()
  });
  await updateDoc(postRef, { likes: increment(1) });
  return true;
}

export async function addComment(postId, userId, text) {
  if (!userId) {
    throw new Error('You must be signed in to comment.');
  }

  const trimmedText = (text || '').trim();
  if (!trimmedText) {
    throw new Error('Comment cannot be empty.');
  }

  const postRef = doc(db, 'posts', postId);
  const postSnapshot = await getDoc(postRef);
  if (!postSnapshot.exists()) {
    throw new Error('Post not found.');
  }

  const userRef = doc(db, 'users', userId);
  const userSnapshot = await getDoc(userRef);
  const commenterName = userSnapshot.exists() ? userSnapshot.data().displayName || 'Writer' : 'Writer';
  const commenterAvatar = userSnapshot.exists() ? userSnapshot.data().photoURL || '' : '';

  await addDoc(collection(db, 'posts', postId, 'comments'), {
    userId,
    authorName: commenterName,
    authorAvatar: commenterAvatar,
    text: trimmedText,
    createdAt: serverTimestamp()
  });

  const postData = postSnapshot.data();
  const authorId = postData.authorId;
  if (authorId && authorId !== userId) {
    const notificationRef = doc(collection(db, 'notifications', authorId, 'alerts'));
    await setDoc(notificationRef, {
      message: `${commenterName} left a comment on your post.`,
      createdAt: serverTimestamp(),
      type: 'comment',
      postId,
      fromUserId: userId
    });
  }
}

export async function incrementViews(postId) {
  const postRef = doc(db, 'posts', postId);
  await updateDoc(postRef, { views: increment(1) });
}

export async function createPost({ title, content, category, emotions = [], authorId, authorName, authorAvatar = '', audioFile = null, published = true, challengeId = null }) {
  if (!authorId) {
    throw new Error('Unauthorized user.');
  }

  const postRef = doc(collection(db, 'posts'));
  let audioURL = null;

  if (audioFile) {
    const audioRef = ref(storage, `audio/${postRef.id}/file`);
    await uploadBytes(audioRef, audioFile);
    audioURL = await getDownloadURL(audioRef);
  }

  const postData = {
    title,
    content,
    category,
    emotions,
    authorId,
    authorName,
    authorAvatar,
    audioURL,
    challengeId,
    likes: 0,
    views: 0,
    createdAt: serverTimestamp(),
    published
  };

  await setDoc(postRef, postData);

  const userRef = doc(db, 'users', authorId);
  const userDoc = await getDoc(userRef);
  const currentCount = userDoc.exists() ? (userDoc.data().postCount || 0) : 0;
  const newPostCount = currentCount + 1;
  let badge = 'Beginner Writer';
  if (newPostCount >= 20) {
    badge = 'Featured Author';
  } else if (newPostCount >= 10) {
    badge = 'Rising Voice';
  } else if (newPostCount >= 5) {
    badge = 'Certified Writer';
  }

  await setDoc(userRef, {
    postCount: increment(1),
    badges: [badge]
  }, { merge: true });

  if (newPostCount >= 5) {
    const certRef = doc(db, 'certificates', authorId);
    await setDoc(certRef, {
      userId: authorId,
      earnedAt: serverTimestamp(),
      postCount: newPostCount
    });

    const notificationRef = doc(collection(db, 'notifications', authorId, 'alerts'));
    await setDoc(notificationRef, {
      message: '🎖 Your certificate is ready!',
      createdAt: serverTimestamp(),
      type: 'certificate'
    });
  }

  return postRef.id;
}
