import { getFirestore, collection, query, where, orderBy, limit, getDocs, doc, getDoc } from 'firebase/firestore';
import { app } from './firebase-config.js';

const db = getFirestore(app);
const currentChallengeShell = document.getElementById('currentChallengeShell');
const challengeTitle = document.getElementById('challengeTitle');
const challengeDescription = document.getElementById('challengeDescription');
const challengeDeadline = document.getElementById('challengeDeadline');
const challengeCountdown = document.getElementById('challengeCountdown');
const challengeParticipants = document.getElementById('challengeParticipants');
const challengeAction = document.getElementById('challengeAction');
const winnerBanner = document.getElementById('winnerBanner');
const winnerName = document.getElementById('winnerName');
const winnerPost = document.getElementById('winnerPost');
const entriesGrid = document.getElementById('entriesGrid');
const archiveContainer = document.getElementById('archiveContainer');
const noActiveChallenge = document.getElementById('noActiveChallenge');

let countdownInterval = null;

function resolveDate(value) {
  if (!value) return null;
  if (typeof value === 'string' || typeof value === 'number') return new Date(value);
  if (typeof value === 'object' && typeof value.toDate === 'function') return value.toDate();
  return value;
}

function formatDate(date) {
  const value = resolveDate(date);
  if (!value) return 'TBD';
  return value.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}

function describeDeadline(date) {
  const value = resolveDate(date);
  if (!value) return 'Deadline not set';
  return `Deadline · ${value.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })} • ${formatDate(value)}`;
}

function updateCountdown(deadline) {
  if (countdownInterval) {
    clearInterval(countdownInterval);
  }

  const target = resolveDate(deadline);
  if (!target || Number.isNaN(target.getTime())) {
    challengeCountdown.textContent = 'Countdown unavailable';
    return;
  }

  const refresh = () => {
    const now = new Date();
    const diff = target - now;
    if (diff <= 0) {
      challengeCountdown.textContent = 'Challenge closed';
      clearInterval(countdownInterval);
      return;
    }

    const days = Math.floor(diff / 86400000);
    const hours = Math.floor((diff % 86400000) / 3600000);
    const minutes = Math.floor((diff % 3600000) / 60000);
    const seconds = Math.floor((diff % 60000) / 1000);

    challengeCountdown.textContent = `${days}d ${hours}h ${minutes}m ${seconds}s left`;
  };

  refresh();
  countdownInterval = setInterval(refresh, 1000);
}

async function getCurrentChallenge() {
  const challengesRef = collection(db, 'challenges');
  const activeQuery = query(challengesRef, where('active', '==', true), orderBy('createdAt', 'desc'), limit(1));
  const activeSnapshot = await getDocs(activeQuery);
  if (!activeSnapshot.empty) {
    return { id: activeSnapshot.docs[0].id, ...activeSnapshot.docs[0].data() };
  }

  const fallbackQuery = query(challengesRef, orderBy('createdAt', 'desc'), limit(1));
  const fallbackSnapshot = await getDocs(fallbackQuery);
  return fallbackSnapshot.empty ? null : { id: fallbackSnapshot.docs[0].id, ...fallbackSnapshot.docs[0].data() };
}

async function getChallengeEntries(challengeId) {
  if (!challengeId) return [];
  const postsRef = collection(db, 'posts');
  const q = query(postsRef, where('challengeId', '==', challengeId), orderBy('likes', 'desc'));
  const snapshot = await getDocs(q);
  return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
}

async function getPastChallenges() {
  const challengesRef = collection(db, 'challenges');
  const q = query(challengesRef, where('active', '==', false), orderBy('deadline', 'desc'));
  const snapshot = await getDocs(q);
  return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
}

function renderCurrentChallenge(challenge) {
  if (!challenge) {
    currentChallengeShell.classList.add('hidden');
    noActiveChallenge.classList.remove('hidden');
    return;
  }

  currentChallengeShell.classList.remove('hidden');
  noActiveChallenge.classList.add('hidden');

  challengeTitle.textContent = challenge.title || 'This Week’s Writing Challenge';
  challengeDescription.textContent = challenge.description || challenge.prompt || 'A bold prompt for your next story.';
  challengeDeadline.textContent = describeDeadline(challenge.deadline);
  challengeParticipants.textContent = `${challenge.participationCount || 0} writers have joined`;
  challengeAction.dataset.challengeId = challenge.id;

  if (challenge.deadline) {
    updateCountdown(challenge.deadline);
  }

  if (!challenge.active && challenge.winnerName) {
    winnerBanner.classList.remove('hidden');
    winnerName.textContent = challenge.winnerName;
    if (challenge.winnerPostTitle) {
      winnerPost.textContent = challenge.winnerPostTitle;
    }
  } else {
    winnerBanner.classList.add('hidden');
  }
}

function renderEntries(entries) {
  if (!entries.length) {
    entriesGrid.innerHTML = '<p class="panel-note">No entries have been submitted for this challenge yet.</p>';
    return;
  }

  entriesGrid.innerHTML = entries.map(entry => `
    <article class="challenge-entry-card card">
      <div class="entry-header">
        <h3>${entry.title || 'Untitled Entry'}</h3>
        <span class="entry-score">★ ${entry.likes || 0}</span>
      </div>
      <p>${entry.content ? entry.content.substring(0, 140) + '...' : 'No excerpt available.'}</p>
      <div class="entry-meta">By ${entry.authorName || 'Anonymous'}</div>
    </article>
  `).join('');
}

function renderArchive(challenges) {
  if (!challenges.length) {
    archiveContainer.innerHTML = '<p class="panel-note">No past challenges are available yet.</p>';
    return;
  }

  archiveContainer.innerHTML = challenges.map(challenge => {
    const endedAt = challenge.deadline ? formatDate(challenge.deadline) : 'Completed';
    const winnerLabel = challenge.winnerName ? `<span class="archive-winner">🏆 ${challenge.winnerName}</span>` : '<span class="archive-closed">Closed</span>';
    return `
      <details class="archive-card">
        <summary>
          <div>
            <strong>${challenge.title || 'Past Challenge'}</strong>
            <div class="summary-meta">${endedAt} · ${challenge.participationCount || 0} entries</div>
          </div>
          ${winnerLabel}
        </summary>
        <div class="archive-body">
          <p>${challenge.description || challenge.prompt || 'No description available.'}</p>
          ${challenge.winnerName ? `<div class="winner-highlight">Winner: ${challenge.winnerName}${challenge.winnerPostTitle ? ` — ${challenge.winnerPostTitle}` : ''}</div>` : ''}
        </div>
      </details>
    `;
  }).join('');
}

challengeAction.addEventListener('click', () => {
  const challengeId = challengeAction.dataset.challengeId;
  if (challengeId) {
    window.location.href = `write.html?challengeId=${encodeURIComponent(challengeId)}`;
  } else {
    window.location.href = 'write.html';
  }
});

async function initChallengePage() {
  const current = await getCurrentChallenge();
  renderCurrentChallenge(current);
  if (current) {
    const entries = await getChallengeEntries(current.id);
    renderEntries(entries);
  }

  const past = await getPastChallenges();
  renderArchive(past);
}

initChallengePage();
