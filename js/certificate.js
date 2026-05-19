import { getFirestore, doc, getDoc, collection, query, where, getDocs } from 'firebase/firestore';
import { app } from './firebase-config.js';

const db = getFirestore(app);
const recipientName = document.getElementById('recipientName');
const citationText = document.getElementById('citationText');
const issueDate = document.getElementById('issueDate');
const downloadButton = document.getElementById('downloadCert');
const shareButton = document.getElementById('shareCert');
const copyNotice = document.getElementById('copyNotice');

function formatIssueDate(date) {
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric'
  }).format(date);
}

function showCopyNotice() {
  copyNotice.classList.remove('hidden');
  setTimeout(() => copyNotice.classList.add('hidden'), 2200);
}

async function fetchPostCount(userId, currentCount) {
  if (typeof currentCount === 'number' && currentCount > 0) {
    return currentCount;
  }

  const postsQuery = query(collection(db, 'posts'), where('authorId', '==', userId));
  const postsSnapshot = await getDocs(postsQuery);
  return postsSnapshot.size;
}

async function loadCertificate() {
  const urlId = new URLSearchParams(window.location.search).get('id');
  if (!urlId) {
    recipientName.textContent = 'Unknown Creator';
    citationText.textContent = 'Unable to load certificate data. Please provide a valid user identifier.';
    return;
  }

  const userRef = doc(db, 'users', urlId);
  const userSnap = await getDoc(userRef);
  if (!userSnap.exists()) {
    recipientName.textContent = 'Unknown Creator';
    citationText.textContent = 'No profile was found for this certificate identifier.';
    return;
  }

  const userData = userSnap.data();
  const displayName = userData.displayName || userData.fullName || 'WritersVerse Creator';
  const postCount = await fetchPostCount(urlId, userData.postCount);
  recipientName.textContent = displayName;
  citationText.textContent = `has demonstrated consistent creativity and passion for the written word by publishing ${postCount} original works on WritersVerse.`;
}

function openPrintView() {
  window.print();
}

async function shareCertificate() {
  const shareUrl = window.location.href;
  const shareData = {
    title: 'WritersVerse Certificate',
    text: `View ${recipientName.textContent}'s WritersVerse certificate.`,
    url: shareUrl
  };

  if (navigator.share) {
    try {
      await navigator.share(shareData);
      return;
    } catch (error) {
      console.warn('Web Share failed', error);
    }
  }

  try {
    await navigator.clipboard.writeText(shareUrl);
    showCopyNotice();
  } catch (error) {
    console.warn('Copy failed', error);
    alert('Unable to copy the link. Please copy the URL manually.');
  }
}

function setLoadingState(isLoading) {
  const loader = document.getElementById('loadingState');
  if (loader) {
    loader.classList.toggle('hidden', !isLoading);
  }
}

issueDate.textContent = `Issued on ${formatIssueDate(new Date())}`;

downloadButton.addEventListener('click', openPrintView);
shareButton.addEventListener('click', shareCertificate);

setLoadingState(true);
loadCertificate().finally(() => setLoadingState(false));
