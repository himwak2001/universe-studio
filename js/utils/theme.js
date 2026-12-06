/**
 * Universe Studio — Microsoft Fluent Light / Dark Theme Manager
 */

const STORAGE_KEY = 'universe-studio-theme';

export function getActiveTheme() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved === 'dark' || saved === 'light') {
    return saved;
  }
  return 'light';
}

export function applyTheme(theme) {
  const normalized = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', normalized);
  document.documentElement.style.colorScheme = normalized;
  localStorage.setItem(STORAGE_KEY, normalized);
  updateThemeToggleButtons(normalized);
  return normalized;
}

export function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme') || getActiveTheme();
  return applyTheme(current === 'dark' ? 'light' : 'dark');
}

function sunSvg() {
  return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
}

function moonSvg() {
  return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
}

export function updateThemeToggleButtons(theme = getActiveTheme()) {
  document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
    const isDark = theme === 'dark';
    btn.setAttribute('aria-pressed', String(isDark));
    btn.setAttribute('title', isDark ? 'Switch to Light theme' : 'Switch to Dark theme');
    btn.innerHTML = isDark
      ? `${sunSvg()}<span>Light</span>`
      : `${moonSvg()}<span>Dark</span>`;
  });
}

export function bindThemeToggles() {
  const active = applyTheme(getActiveTheme());
  updateThemeToggleButtons(active);

  document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
    if (btn.dataset.themeBound === 'true') return;
    btn.dataset.themeBound = 'true';
    btn.addEventListener('click', () => toggleTheme());
  });
}

// Apply immediately on module load
applyTheme(getActiveTheme());
