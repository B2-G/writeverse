export const quotes = [
  'The next great verse begins with a single gold-lined thought.',
  'WriteVerse is where ancient ink meets the pulse of tomorrow.',
  'Every line you craft is a lantern in the library of dreams.',
  'Turn your memory into a gilded page with the right rhythm.',
  'The best stories are made of shadow, shimmer, and quiet courage.',
  'In WriteVerse, even silence becomes a poem.'
];

export function getRandomQuote() {
  return quotes[Math.floor(Math.random() * quotes.length)];
}

export function formatDateString(date) {
  if (!date) return '';
  const value = typeof date === 'string' || typeof date === 'number' ? new Date(date) : date;
  return value.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric'
  });
}

export function formatRelativeTime(date) {
  if (!date) return '';
  const now = new Date();
  const then = typeof date === 'string' || typeof date === 'number' ? new Date(date) : date;
  const diffMs = now - then;
  const minutes = Math.floor(diffMs / 60000);
  const hours = Math.floor(diffMs / 3600000);
  const days = Math.floor(diffMs / 86400000);
  const weeks = Math.floor(diffMs / 604800000);

  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`;
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  if (days < 7) return `${days} day${days === 1 ? '' : 's'} ago`;
  return `${weeks} week${weeks === 1 ? '' : 's'} ago`;
}

export function formatRelativeTime(date) {
  if (!date) return '';
  const now = new Date();
  const then = typeof date === 'string' || typeof date === 'number' ? new Date(date) : date;
  const diffMs = now - then;
  const minutes = Math.floor(diffMs / 60000);
  const hours = Math.floor(diffMs / 3600000);
  const days = Math.floor(diffMs / 86400000);
  const weeks = Math.floor(diffMs / 604800000);

  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`;
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  if (days < 7) return `${days} day${days === 1 ? '' : 's'} ago`;
  return `${weeks} week${weeks === 1 ? '' : 's'} ago`;
}
