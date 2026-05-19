import { getAuth, onAuthStateChanged } from "firebase/auth";
import { getFirestore, collection, doc, getDoc, getDocs, query, where, orderBy, limit, onSnapshot, updateDoc, deleteDoc, increment, setDoc, addDoc, serverTimestamp } from "firebase/firestore";
import { app } from "./firebase-config.js";

const auth = getAuth(app);
const db = getFirestore(app);
const homeUrl = window.location.pathname.includes('/admin/') ? '../index.html' : 'index.html';

const totalUsersEl = document.getElementById('totalUsers');
const totalPostsEl = document.getElementById('totalPosts');
const totalCertificatesEl = document.getElementById('totalCertificates');
const activeChallengesEl = document.getElementById('activeChallenges');
const activityFeedEl = document.getElementById('activityFeed');
const registrationsTableBody = document.querySelector('#registrationsTable tbody');
const postsTableBody = document.querySelector('#postsTable tbody');

const journalSearchInput = document.getElementById('journalSearchInput');
const journalCategoryFilter = document.getElementById('journalCategoryFilter');
const journalPostsTableBody = document.querySelector('#journalPostsTable tbody');
const journalPageLabel = document.getElementById('journalPageLabel');
const journalPrevPage = document.getElementById('journalPrevPage');
const journalNextPage = document.getElementById('journalNextPage');
const selectedPostsList = document.getElementById('selectedPostsList');
const journalEditionInput = document.getElementById('journalEditionInput');
const journalTitleInput = document.getElementById('journalTitleInput');
const journalTypeSelect = document.getElementById('journalTypeSelect');
const publishJournalButton = document.getElementById('publishJournalButton');
const journalMessage = document.getElementById('journalMessage');
const selectedCountEl = document.getElementById('selectedCount');

const activeChallengeCard = document.getElementById('activeChallengeCard');
const challengeEntriesCount = document.getElementById('challengeEntriesCount');
const challengeTimeRemaining = document.getElementById('challengeTimeRemaining');
const challengeTitleInput = document.getElementById('challengeTitle');
const challengeDescriptionInput = document.getElementById('challengeDescription');
const challengeDeadlineInput = document.getElementById('challengeDeadline');
const activateChallengeButton = document.getElementById('activateChallengeButton');
const pastChallengesTableBody = document.querySelector('#pastChallengesTable tbody');
const winnerModal = document.getElementById('winnerModal');
const winnerModalTitle = document.getElementById('winnerModalTitle');
const winnerEntriesList = document.getElementById('winnerEntriesList');
const winnerCloseButton = document.getElementById('winnerCloseButton');

let recentUsers = [];
let recentPosts = [];
let allJournalPosts = [];
let filteredJournalPosts = [];
let selectedPosts = [];
let currentJournalPage = 1;
const journalPageSize = 8;
let dragSourceId = null;
let challengesList = [];
let activeChallenge = null;
let selectedWinnerChallengeId = null;

function redirectHome() {
  window.location.href = homeUrl;
}

function resolveDate(value) {
  if (!value) return null;
  if (typeof value === 'string' || typeof value === 'number') return new Date(value);
  if (value.toDate && typeof value.toDate === 'function') return value.toDate();
  return value;
}

function formatAdminDate(value) {
  const date = resolveDate(value);
  if (!date) return 'Unknown';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}

function formatActivityTime(value) {
  const date = resolveDate(value);
  if (!date) return '';
  return date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit'
  });
}

async function checkAdminRole(user) {
  if (!user) {
    redirectHome();
    return false;
  }

  try {
    const userRef = doc(db, 'users', user.uid);
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) {
      redirectHome();
      return false;
    }

    const role = userSnap.data().role;
    if (role !== 'admin') {
      redirectHome();
      return false;
    }

    return true;
  } catch (error) {
    console.error('Admin role check failed', error);
    redirectHome();
    return false;
  }
}

async function getAdminStats() {
  try {
    const usersSnapshot = await getDocs(collection(db, 'users'));
    const postsSnapshot = await getDocs(collection(db, 'posts'));
    const certificateSnapshot = await getDocs(collection(db, 'certificates'));
    const challengesSnapshot = await getDocs(query(collection(db, 'challenges'), where('active', '==', true)));

    if (totalUsersEl) totalUsersEl.textContent = usersSnapshot.size;
    if (totalPostsEl) totalPostsEl.textContent = postsSnapshot.size;
    if (totalCertificatesEl) totalCertificatesEl.textContent = certificateSnapshot.size;
    if (activeChallengesEl) activeChallengesEl.textContent = challengesSnapshot.size;
  } catch (error) {
    console.error('Unable to load admin stats', error);
  }
}

function showJournalMessage(message, isError = false) {
  if (!journalMessage) return;
  journalMessage.textContent = message;
  journalMessage.classList.remove('success', 'error');
  journalMessage.classList.add(isError ? 'error' : 'success');
}

function clearJournalMessage() {
  if (!journalMessage) return;
  journalMessage.textContent = '';
  journalMessage.classList.remove('success', 'error');
}

function formatRemainingTime(deadline) {
  const now = new Date();
  const end = resolveDate(deadline);
  if (!end || end <= now) return 'Expired';
  const diff = end - now;
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  const minutes = Math.floor((diff % 3600000) / 60000);
  return `${days}d ${hours}h ${minutes}m`;
}

function renderActiveChallenge() {
  if (!activeChallengeCard) return;

  if (!activeChallenge) {
    activeChallengeCard.innerHTML = `
      <div class="card">
        <h2>Current Active Challenge</h2>
        <p class="empty-state">No active challenge is running. Create a new challenge to begin.</p>
      </div>
    `;
    return;
  }

  activeChallengeCard.innerHTML = `
    <div class="card">
      <h2>${activeChallenge.title}</h2>
      <p>${activeChallenge.description || 'No description provided.'}</p>
      <div class="challenge-summary">
        <div>
          <strong>Entries</strong>
          <span id="challengeEntriesCount">${activeChallenge.entriesCount || 0}</span>
        </div>
        <div>
          <strong>Time remaining</strong>
          <span id="challengeTimeRemaining">${formatRemainingTime(activeChallenge.deadline)}</span>
        </div>
      </div>
    </div>
  `;
}

function renderPastChallenges() {
  if (!pastChallengesTableBody) return;
  if (!challengesList.length) {
    pastChallengesTableBody.innerHTML = '<tr><td colspan="6">No challenge history found.</td></tr>';
    return;
  }

  pastChallengesTableBody.innerHTML = challengesList.map((challenge) => {
    const start = formatAdminDate(challenge.createdAt);
    const end = formatAdminDate(challenge.deadline);
    const entries = challenge.entriesCount || 0;
    const winner = challenge.winnerName || 'TBD';
    const closed = !challenge.active;
    const actionButton = closed && !challenge.winnerPostId
      ? `<button class="btn-secondary admin-btn select-winner" data-id="${challenge.id}">Select Winner</button>`
      : closed
        ? `<span class="badge featured">${winner}</span>`
        : '<span class="badge">Active</span>';

    return `
      <tr>
        <td>${challenge.title}</td>
        <td>${start}</td>
        <td>${end}</td>
        <td>${entries}</td>
        <td>${winner}</td>
        <td>${actionButton}</td>
      </tr>
    `;
  }).join('');
}

function openWinnerModal(challengeId, challengeTitle) {
  selectedWinnerChallengeId = challengeId;
  if (!winnerModal || !winnerModalTitle || !winnerEntriesList) return;
  winnerModalTitle.textContent = `Select winner for “${challengeTitle}”`;
  winnerEntriesList.innerHTML = '<li class="empty-state">Loading entries...</li>';
  winnerModal.classList.remove('hidden');
  loadChallengeEntries(challengeId);
}

function closeWinnerModal() {
  if (!winnerModal) return;
  winnerModal.classList.add('hidden');
  selectedWinnerChallengeId = null;
}

async function loadChallengeEntries(challengeId) {
  if (!winnerEntriesList) return;

  try {
    const entriesQuery = query(collection(db, 'posts'), where('challengeId', '==', challengeId));
    const entriesSnapshot = await getDocs(entriesQuery);
    const entries = entriesSnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));

    if (!entries.length) {
      winnerEntriesList.innerHTML = '<li class="empty-state">No entries found for this challenge.</li>';
      return;
    }

    winnerEntriesList.innerHTML = entries.map((entry) => `
      <li class="selected-post" data-id="${entry.id}" data-author="${entry.authorId || ''}">
        <div>
          <strong>${entry.title || 'Untitled'}</strong>
          <small>${entry.authorName || 'Anonymous'} · ${entry.category || 'General'}</small>
        </div>
        <button class="btn-primary select-challenge-winner" data-post-id="${entry.id}" data-author-id="${entry.authorId || ''}">Crown</button>
      </li>
    `).join('');
  } catch (error) {
    console.error('Unable to load challenge entries', error);
    winnerEntriesList.innerHTML = '<li class="empty-state">Unable to load entries.</li>';
  }
}

async function notifyAuthor(authorId, message) {
  if (!authorId) return;
  try {
    const notificationRef = collection(db, 'notifications', authorId, 'alerts');
    await addDoc(notificationRef, {
      message,
      createdAt: serverTimestamp(),
      type: 'challenge'
    });
  } catch (error) {
    console.error('Unable to send notification to author', error);
  }
}

async function createChallenge(title, description, deadline) {
  if (!title || !description || !deadline) {
    showJournalMessage('Provide a title, description, and deadline to activate a challenge.', true);
    return;
  }

  try {
    const activeQuery = query(collection(db, 'challenges'), where('active', '==', true));
    const activeSnapshot = await getDocs(activeQuery);
    const deactivations = activeSnapshot.docs.map((docSnap) => updateDoc(doc(db, 'challenges', docSnap.id), { active: false }));
    await Promise.all(deactivations);

    const newChallengeRef = doc(collection(db, 'challenges'));
    await setDoc(newChallengeRef, {
      title,
      description,
      deadline: new Date(deadline),
      active: true,
      entriesCount: 0,
      createdAt: serverTimestamp()
    });

    showJournalMessage('New challenge activated.', false);
    challengeTitleInput.value = '';
    challengeDescriptionInput.value = '';
    challengeDeadlineInput.value = '';
    loadChallengeRecords();
  } catch (error) {
    console.error('Unable to create challenge', error);
    showJournalMessage('Unable to activate challenge. Try again.', true);
  }
}

async function selectWinner(challengeId, postId, authorId) {
  if (!challengeId || !postId || !authorId) return;

  try {
    const challengeRef = doc(db, 'challenges', challengeId);
    const postRef = doc(db, 'posts', postId);
    const challengeSnap = await getDoc(challengeRef);
    const postSnap = await getDoc(postRef);
    if (!challengeSnap.exists() || !postSnap.exists()) return;

    const challengeData = challengeSnap.data();
    const authorName = postSnap.data().authorName || 'Winner';

    await updateDoc(challengeRef, {
      winnerPostId: postId,
      winnerAuthorId: authorId,
      winnerName: authorName
    });

    await updateDoc(postRef, { challengeWinner: true });
    await notifyAuthor(authorId, '🎉 Your work has been crowned the winner of the WriteVerse challenge!');
    showJournalMessage('Winner selected and notified.', false);
    closeWinnerModal();
    loadChallengeRecords();
  } catch (error) {
    console.error('Unable to select challenge winner', error);
    showJournalMessage('Unable to select winner. Try again.', true);
  }
}

async function loadChallengeRecords() {
  try {
    const challengesQuery = query(collection(db, 'challenges'), orderBy('createdAt', 'desc'));
    const snapshot = await getDocs(challengesQuery);
    challengesList = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    activeChallenge = challengesList.find((challenge) => challenge.active) || null;

    if (activeChallenge) {
      const postsQuery = query(collection(db, 'posts'), where('challengeId', '==', activeChallenge.id));
      const entriesSnapshot = await getDocs(postsQuery);
      activeChallenge.entriesCount = entriesSnapshot.size;
    }

    renderActiveChallenge();
    renderPastChallenges();
  } catch (error) {
    console.error('Unable to load challenges', error);
  }
}

function attachChallengeInteractions() {
  if (activateChallengeButton) {
    activateChallengeButton.addEventListener('click', () => {
      const title = challengeTitleInput?.value.trim() || '';
      const description = challengeDescriptionInput?.value.trim() || '';
      const deadline = challengeDeadlineInput?.value;
      createChallenge(title, description, deadline);
    });
  }

  if (pastChallengesTableBody) {
    pastChallengesTableBody.addEventListener('click', (event) => {
      const button = event.target.closest('button.select-winner');
      if (!button) return;
      const challengeId = button.dataset.id;
      const challenge = challengesList.find((item) => item.id === challengeId);
      if (!challenge) return;
      openWinnerModal(challengeId, challenge.title);
    });
  }

  if (winnerCloseButton) {
    winnerCloseButton.addEventListener('click', closeWinnerModal);
  }

  if (winnerEntriesList) {
    winnerEntriesList.addEventListener('click', async (event) => {
      const button = event.target.closest('button.select-challenge-winner');
      if (!button) return;
      const postId = button.dataset.postId;
      const authorId = button.dataset.authorId;
      await selectWinner(selectedWinnerChallengeId, postId, authorId);
    });
  }
}

function initChallengeManager() {
  loadChallengeRecords();
  attachChallengeInteractions();
}

function renderActivityFeed() {
  if (!activityFeedEl) return;

  const merged = [...recentUsers.map((item) => ({ ...item, type: 'user' })), ...recentPosts.map((item) => ({ ...item, type: 'post' }))];
  merged.sort((a, b) => resolveDate(b.createdAt) - resolveDate(a.createdAt));

  activityFeedEl.innerHTML = merged.slice(0, 10).map((item) => {
    if (item.type === 'user') {
      return `
        <div class="activity-item">
          <div>
            <span class="activity-label">New registration</span>
            <p>${item.name} joined with ${item.badge || 'Writer'} badge.</p>
          </div>
          <span class="activity-time">${formatActivityTime(item.createdAt)}</span>
        </div>
      `;
    }

    return `
      <div class="activity-item">
        <div>
          <span class="activity-label">New post</span>
          <p>${item.title} by ${item.authorName || 'Anonymous'}</p>
        </div>
        <span class="activity-time">${formatActivityTime(item.createdAt)}</span>
      </div>
    `;
  }).join('');
}

function renderRegistrationsTable(users) {
  if (!registrationsTableBody) return;
  if (!users.length) {
    registrationsTableBody.innerHTML = '<tr><td colspan="5">No recent registrations.</td></tr>';
    return;
  }

  registrationsTableBody.innerHTML = users.map((user) => {
    const name = user.displayName || 'Unnamed';
    const email = user.email || '—';
    const posts = user.postCount || 0;
    const badge = (user.badges && user.badges[0]) || 'Writer';
    const joined = formatAdminDate(user.createdAt);
    return `
      <tr>
        <td>${name}</td>
        <td>${email}</td>
        <td>${posts}</td>
        <td>${badge}</td>
        <td>${joined}</td>
      </tr>
    `;
  }).join('');
}

function renderPostsTable(posts) {
  if (!postsTableBody) return;
  if (!posts.length) {
    postsTableBody.innerHTML = '<tr><td colspan="6">No recent posts.</td></tr>';
    return;
  }

  postsTableBody.innerHTML = posts.map((post) => {
    const title = post.title || 'Untitled';
    const author = post.authorName || 'Anonymous';
    const category = post.category || 'General';
    const likes = post.likes || 0;
    const date = formatAdminDate(post.createdAt);
    const featured = post.featured ? 'featured' : '';
    const featureButton = post.featured ? '<button class="btn-secondary admin-btn disabled" disabled>Featured</button>' : `<button class="btn-secondary admin-btn" data-action="feature" data-id="${post.id}">Feature</button>`;
    return `
      <tr class="${featured}">
        <td>${title}</td>
        <td>${author}</td>
        <td>${category}</td>
        <td>${likes}</td>
        <td>${date}</td>
        <td class="admin-action-cell">
          ${featureButton}
          <button class="btn-secondary admin-btn danger" data-action="delete" data-id="${post.id}">Delete</button>
        </td>
      </tr>
    `;
  }).join('');
}

async function featurePost(postId) {
  if (!postId) return;
  try {
    const postRef = doc(db, 'posts', postId);
    const postSnap = await getDoc(postRef);
    if (!postSnap.exists()) return;

    const postData = postSnap.data();
    await updateDoc(postRef, { featured: true });

    if (postData.authorId) {
      const notificationRef = doc(collection(db, 'notifications', postData.authorId, 'alerts'));
      await setDoc(notificationRef, {
        message: 'Your entry was featured by the admin team.',
        createdAt: serverTimestamp(),
        type: 'featured',
        postId
      });
    }

    await loadRecentPosts();
    getAdminStats();
  } catch (error) {
    console.error('Unable to feature post', error);
  }
}

async function deletePost(postId) {
  if (!postId || !confirm('Delete this post permanently?')) return;
  try {
    const postRef = doc(db, 'posts', postId);
    const postSnap = await getDoc(postRef);
    if (!postSnap.exists()) return;

    const postData = postSnap.data();
    await deleteDoc(postRef);

    if (postData.authorId) {
      const userRef = doc(db, 'users', postData.authorId);
      const userSnap = await getDoc(userRef);
      if (userSnap.exists()) {
        const currentCount = userSnap.data().postCount || 0;
        if (currentCount > 0) {
          await updateDoc(userRef, { postCount: increment(-1) });
        }
      }
    }

    await loadRecentPosts();
    getAdminStats();
  } catch (error) {
    console.error('Unable to delete post', error);
  }
}

function attachPostActions() {
  if (!postsTableBody) return;
  postsTableBody.addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const action = button.dataset.action;
    const postId = button.dataset.id;
    if (action === 'feature') {
      await featurePost(postId);
    } else if (action === 'delete') {
      await deletePost(postId);
    }
  });
}

function buildJournalCategoryOptions() {
  if (!journalCategoryFilter) return;
  const categories = Array.from(new Set(allJournalPosts.map((post) => post.category || 'General'))).sort();
  journalCategoryFilter.innerHTML = '<option value="all">All categories</option>' + categories.map((category) => `
        <option value="${category}">${category}</option>
      `).join('');
}

function updateJournalPagination() {
  if (!journalPageLabel || !journalPrevPage || !journalNextPage) return;
  const totalPages = Math.max(1, Math.ceil(filteredJournalPosts.length / journalPageSize));
  if (currentJournalPage > totalPages) currentJournalPage = totalPages;
  journalPageLabel.textContent = `Page ${currentJournalPage} of ${totalPages}`;
  journalPrevPage.disabled = currentJournalPage <= 1;
  journalNextPage.disabled = currentJournalPage >= totalPages;
}

function renderJournalPosts() {
  if (!journalPostsTableBody) return;
  const start = (currentJournalPage - 1) * journalPageSize;
  const pagePosts = filteredJournalPosts.slice(start, start + journalPageSize);

  if (!pagePosts.length) {
    journalPostsTableBody.innerHTML = '<tr><td colspan="6">No matching posts found.</td></tr>';
    return;
  }

  journalPostsTableBody.innerHTML = pagePosts.map((post) => {
    const selected = selectedPosts.some((item) => item.id === post.id) ? 'checked' : '';
    return `
      <tr>
        <td><label class="checkbox-label"><input type="checkbox" data-id="${post.id}" ${selected}></label></td>
        <td>${post.title || 'Untitled'}</td>
        <td>${post.authorName || 'Anonymous'}</td>
        <td>${post.category || 'General'}</td>
        <td>${post.likes || 0}</td>
        <td>${formatAdminDate(post.createdAt)}</td>
      </tr>
    `;
  }).join('');
}

function renderSelectedPosts() {
  if (!selectedPostsList || !selectedCountEl) return;

  selectedCountEl.textContent = selectedPosts.length;
  if (!selectedPosts.length) {
    selectedPostsList.innerHTML = '<li class="empty-state">Select posts from the left to build the journal.</li>';
    return;
  }

  selectedPostsList.innerHTML = selectedPosts.map((post, index) => `
      <li class="selected-post" draggable="true" data-id="${post.id}" data-index="${index}">
          <span class="drag-handle">☰</span>
          <div>
              <strong>${post.title || 'Untitled'}</strong>
              <small>${post.authorName || 'Anonymous'} · ${post.category || 'General'}</small>
          </div>
          <button class="btn-secondary remove-post" data-id="${post.id}" type="button">Remove</button>
      </li>
  `).join('');
}

function updateFilteredJournalPosts() {
  const searchTerm = journalSearchInput?.value.trim().toLowerCase() || '';
  const category = journalCategoryFilter?.value || 'all';
  filteredJournalPosts = allJournalPosts.filter((post) => {
    const matchesCategory = category === 'all' || (post.category || 'General') === category;
    if (!matchesCategory) return false;
    if (!searchTerm) return true;

    const title = (post.title || '').toLowerCase();
    const author = (post.authorName || '').toLowerCase();
    const categoryText = (post.category || 'General').toLowerCase();
    return title.includes(searchTerm) || author.includes(searchTerm) || categoryText.includes(searchTerm);
  });

  currentJournalPage = 1;
  renderJournalPosts();
  updateJournalPagination();
}

function handleJournalSelection(event) {
  const checkbox = event.target.closest('input[type="checkbox"][data-id]');
  if (!checkbox) return;
  const postId = checkbox.dataset.id;
  const post = allJournalPosts.find((item) => item.id === postId);
  if (!post) return;

  if (checkbox.checked) {
    if (!selectedPosts.some((item) => item.id === postId)) {
      selectedPosts.push(post);
    }
  } else {
    selectedPosts = selectedPosts.filter((item) => item.id !== postId);
  }

  renderSelectedPosts();
}

function handleSelectedPostActions(event) {
  const removeButton = event.target.closest('button.remove-post');
  if (!removeButton) return;
  const postId = removeButton.dataset.id;
  selectedPosts = selectedPosts.filter((item) => item.id !== postId);
  renderSelectedPosts();
  renderJournalPosts();
}

function handleDragStart(event) {
  const item = event.target.closest('.selected-post');
  if (!item) return;
  dragSourceId = item.dataset.id;
  event.dataTransfer.effectAllowed = 'move';
}

function handleDragOver(event) {
  event.preventDefault();
  const target = event.target.closest('.selected-post');
  if (!target || target.dataset.id === dragSourceId) return;
  target.classList.add('drag-over');
}

function handleDragLeave(event) {
  const target = event.target.closest('.selected-post');
  if (target) target.classList.remove('drag-over');
}

function handleDrop(event) {
  event.preventDefault();
  const target = event.target.closest('.selected-post');
  if (!target || !dragSourceId) return;
  const targetId = target.dataset.id;
  if (targetId === dragSourceId) return;

  const sourceIndex = selectedPosts.findIndex((item) => item.id === dragSourceId);
  const targetIndex = selectedPosts.findIndex((item) => item.id === targetId);
  if (sourceIndex < 0 || targetIndex < 0) return;

  const [movedPost] = selectedPosts.splice(sourceIndex, 1);
  selectedPosts.splice(targetIndex, 0, movedPost);
  renderSelectedPosts();
  renderJournalPosts();
}

function handleDragEnd() {
  selectedPostsList?.querySelectorAll('.selected-post').forEach((item) => item.classList.remove('drag-over'));
  dragSourceId = null;
}

async function notifyAuthors(postIds, message) {
  try {
    const notifications = postIds.map(async (postId) => {
      let authorId;
      const localPost = allJournalPosts.find((post) => post.id === postId);
      if (localPost?.authorId) {
        authorId = localPost.authorId;
      } else {
        const postSnap = await getDoc(doc(db, 'posts', postId));
        if (!postSnap.exists()) return;
        authorId = postSnap.data().authorId;
      }

      if (!authorId) return;
      const notificationRef = collection(db, 'notifications', authorId, 'alerts');
      await addDoc(notificationRef, {
        message,
        createdAt: serverTimestamp(),
        type: 'journal',
        postId
      });
    });

    await Promise.all(notifications);
  } catch (error) {
    console.error('Unable to send journal notifications', error);
  }
}

async function publishJournal(title, edition, postIds, type) {
  if (!title || !edition || !postIds.length) {
    showJournalMessage('Provide a title, edition, and at least one post before publishing.', true);
    return;
  }

  try {
    const journalRef = doc(collection(db, 'journals'));
    await setDoc(journalRef, {
      title,
      edition,
      posts: postIds,
      publishedAt: serverTimestamp(),
      type
    });

    const updatePromises = postIds.map((postId) => updateDoc(doc(db, 'posts', postId), { inJournal: true }));
    await Promise.all(updatePromises);

    await notifyAuthors(postIds, '🎉 Your work was selected for the WriteVerse Journal!');
    showJournalMessage('Journal published successfully.', false);
    selectedPosts = [];
    renderSelectedPosts();
    renderJournalPosts();
  } catch (error) {
    console.error('Unable to publish journal', error);
    showJournalMessage('Unable to publish the journal. Please try again.', true);
  }
}

async function loadRecentRegistrations() {
  const usersQuery = query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(10));
  onSnapshot(usersQuery, (snapshot) => {
    recentUsers = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    renderRegistrationsTable(recentUsers);
    renderActivityFeed();
  });
}

async function loadRecentPosts() {
  const postsQuery = query(collection(db, 'posts'), orderBy('createdAt', 'desc'), limit(10));
  onSnapshot(postsQuery, (snapshot) => {
    recentPosts = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    renderPostsTable(recentPosts);
    renderActivityFeed();
  });
}

async function loadJournalPosts() {
  if (!journalPostsTableBody) return;

  const postsQuery = query(collection(db, 'posts'), orderBy('createdAt', 'desc'));
  onSnapshot(postsQuery, (snapshot) => {
    allJournalPosts = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    allJournalPosts = allJournalPosts.filter((post) => post.published !== false);
    buildJournalCategoryOptions();
    updateFilteredJournalPosts();
  });
}

function attachJournalInteractions() {
  if (journalSearchInput) {
    journalSearchInput.addEventListener('input', () => {
      clearJournalMessage();
      updateFilteredJournalPosts();
    });
  }

  if (journalCategoryFilter) {
    journalCategoryFilter.addEventListener('change', () => {
      clearJournalMessage();
      updateFilteredJournalPosts();
    });
  }

  if (journalPostsTableBody) {
    journalPostsTableBody.addEventListener('change', handleJournalSelection);
  }

  if (selectedPostsList) {
    selectedPostsList.addEventListener('click', handleSelectedPostActions);
    selectedPostsList.addEventListener('dragstart', handleDragStart);
    selectedPostsList.addEventListener('dragover', handleDragOver);
    selectedPostsList.addEventListener('dragleave', handleDragLeave);
    selectedPostsList.addEventListener('drop', handleDrop);
    selectedPostsList.addEventListener('dragend', handleDragEnd);
  }

  if (journalPrevPage) {
    journalPrevPage.addEventListener('click', () => {
      if (currentJournalPage > 1) {
        currentJournalPage -= 1;
        renderJournalPosts();
        updateJournalPagination();
      }
    });
  }

  if (journalNextPage) {
    journalNextPage.addEventListener('click', () => {
      const totalPages = Math.max(1, Math.ceil(filteredJournalPosts.length / journalPageSize));
      if (currentJournalPage < totalPages) {
        currentJournalPage += 1;
        renderJournalPosts();
        updateJournalPagination();
      }
    });
  }

  if (publishJournalButton) {
    publishJournalButton.addEventListener('click', () => {
      const title = journalTitleInput?.value.trim() || '';
      const edition = journalEditionInput?.value.trim() || '';
      const type = journalTypeSelect?.value || 'weekly';
      publishJournal(title, edition, selectedPosts.map((item) => item.id), type);
    });
  }
}

function initJournalPanel() {
  if (!journalPostsTableBody) return;
  loadJournalPosts();
  attachJournalInteractions();
  renderSelectedPosts();
  updateJournalPagination();
}

async function initAdminDashboard() {
  await getAdminStats();
  await loadRecentRegistrations();
  await loadRecentPosts();
  attachPostActions();
}

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    redirectHome();
    return;
  }

  const authorized = await checkAdminRole(user);
  if (authorized) {
    initAdminDashboard();
    initJournalPanel();
    initChallengeManager();
  }
});
