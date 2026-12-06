/**
 * Universe Studio — Formatting, Slug & Status Helpers
 */

/**
 * Converts free text into a URL-safe lowercase slug matching the DB constraint:
 * ^[a-z0-9]+(?:-[a-z0-9]+)*$
 * @param {string} value
 * @returns {string}
 */
export function slugify(value) {
  return String(value ?? '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function isValidSlug(value) {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(value ?? ''));
}

export function isValidUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value ?? ''));
}

export function formatDateTime(isoString) {
  if (!isoString) return '-';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function formatDate(isoString) {
  if (!isoString) return '-';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
}

export function estimateReadingTime(wordCount) {
  const words = Number(wordCount) || 0;
  const minutes = Math.max(1, Math.round(words / 200));
  return `${minutes} min read`;
}

export function formatRelativeTime(isoString) {
  if (!isoString) return '-';
  const date = new Date(isoString);
  const diffSeconds = Math.round((date.getTime() - Date.now()) / 1000);
  if (Number.isNaN(diffSeconds)) return '-';

  const abs = Math.abs(diffSeconds);
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });

  if (abs < 60) return rtf.format(diffSeconds, 'second');
  if (abs < 3600) return rtf.format(Math.round(diffSeconds / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diffSeconds / 3600), 'hour');
  if (abs < 2592000) return rtf.format(Math.round(diffSeconds / 86400), 'day');
  return formatDateTime(isoString);
}

const STATUS_BADGE_MAP = {
  DRAFT: 'badge--warning',
  IN_REVIEW: 'badge--info',
  APPROVED: 'badge--accent',
  PUBLISHED: 'badge--success',
  ARCHIVED: 'badge--muted'
};

export function statusBadgeClass(status) {
  return STATUS_BADGE_MAP[status] || 'badge--muted';
}

export function formatStatusLabel(status) {
  return String(status || 'DRAFT').replaceAll('_', ' ');
}

const REVEAL_BADGE_MAP = {
  UNREVEALED: 'badge--warning',
  HINTED: 'badge--info',
  REVEALED: 'badge--success',
  RED_HERRING: 'badge--danger'
};

export function revealBadgeClass(status) {
  return REVEAL_BADGE_MAP[status] || 'badge--muted';
}

const CONNECTION_TYPE_LABELS = {
  CLUE_LINK: 'Clue Link',
  CHARACTER_EVENT: 'Character / Event',
  OBJECT_APPEARANCE: 'Object Appearance',
  HISTORICAL_EVENT: 'Historical Event',
  FORESHADOWING: 'Foreshadowing',
  OTHER: 'Other'
};

export function formatConnectionType(type) {
  return CONNECTION_TYPE_LABELS[type] || formatStatusLabel(type);
}
