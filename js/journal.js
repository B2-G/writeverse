import { getFirestore, collection, query, orderBy, getDocs, doc, getDoc } from 'firebase/firestore';
import { app } from './firebase-config.js';

const db = getFirestore(app);
const editionsContainer = document.getElementById('editionsContainer');
const editionDetail = document.getElementById('editionDetail');
const detailTitle = document.getElementById('detailTitle');
const detailDate = document.getElementById('detailDate');
const editionPosts = document.getElementById('editionPosts');
const closeDetail = document.getElementById('closeDetail');
const filterTabs = document.querySelectorAll('.tab-pill');

let allJournals = [];

function formatDate(date) {
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric'
  }).format(date);
}

function createEditionCard(journal) {
  const card = document.createElement('div');
  card.className = 'edition-card';
  card.innerHTML = `
    <div class="edition-cover">
      <h3>${journal.title}</h3>
      <blockquote class="cover-quote">${journal.coverQuote || 'Featured writings'}</blockquote>
      <div class="writer-avatars">
        ${journal.featuredWriters?.map(writer => `<img src="${writer.avatar || 'images/avatar-placeholder.png'}" alt="${writer.name}" class="avatar">`).join('') || ''}
      </div>
      <p class="edition-date">${formatDate(journal.createdAt.toDate())}</p>
    </div>
    <button class="btn-primary read-edition" data-id="${journal.id}">Read Edition</button>
  `;
  return card;
}

function createFeaturedPost(post) {
  const postElement = document.createElement('article');
  postElement.className = 'featured-post';
  postElement.innerHTML = `
    <div class="post-ribbon">Featured in Journal</div>
    <h4>${post.title}</h4>
    <p class="post-excerpt">${post.content.substring(0, 200)}...</p>
    <div class="post-meta">
      <span>By ${post.authorName}</span>
      <span>${formatDate(post.createdAt.toDate())}</span>
    </div>
  `;
  return postElement;
}

async function getJournals() {
  const journalsQuery = query(collection(db, 'journals'), orderBy('createdAt', 'desc'));
  const snapshot = await getDocs(journalsQuery);
  return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
}

async function getJournalPosts(journalId) {
  const journalRef = doc(db, 'journals', journalId);
  const journalSnap = await getDoc(journalRef);
  if (!journalSnap.exists()) return [];

  const journalData = journalSnap.data();
  const postIds = journalData.postIds || [];
  const posts = [];

  for (const postId of postIds) {
    const postRef = doc(db, 'posts', postId);
    const postSnap = await getDoc(postRef);
    if (postSnap.exists()) {
      posts.push({ id: postSnap.id, ...postSnap.data() });
    }
  }

  return posts;
}

function filterEditions(filter) {
  const filtered = allJournals.filter(journal => {
    if (filter === 'all') return true;
    return journal.type === filter;
  });
  renderEditions(filtered);
}

function renderEditions(journals) {
  editionsContainer.innerHTML = '';
  journals.forEach(journal => {
    const card = createEditionCard(journal);
    editionsContainer.appendChild(card);
  });
}

async function showEditionDetail(journalId) {
  const journal = allJournals.find(j => j.id === journalId);
  if (!journal) return;

  detailTitle.textContent = journal.title;
  detailDate.textContent = `Published ${formatDate(journal.createdAt.toDate())}`;

  const posts = await getJournalPosts(journalId);
  editionPosts.innerHTML = '';
  posts.forEach(post => {
    const postElement = createFeaturedPost(post);
    editionPosts.appendChild(postElement);
  });

  editionDetail.classList.remove('hidden');
}

function hideEditionDetail() {
  editionDetail.classList.add('hidden');
}

editionsContainer.addEventListener('click', (e) => {
  if (e.target.classList.contains('read-edition')) {
    const journalId = e.target.dataset.id;
    showEditionDetail(journalId);
  }
});

closeDetail.addEventListener('click', hideEditionDetail);

filterTabs.forEach(tab => {
  tab.addEventListener('click', () => {
    filterTabs.forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    filterEditions(tab.dataset.filter);
  });
});

async function init() {
  allJournals = await getJournals();
  renderEditions(allJournals);
}

init();
