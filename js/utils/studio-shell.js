/**
 * Universe Studio — Persistent Studio Shell & Zero-Reload Navigation
 */

import { appUrl } from '../config.js';
import { requireAuth, signOut } from '../services/auth.js';
import { clearAllStudioCache } from '../services/studio-cache.js';
import { escapeHtml, qs, setButtonLoading } from './dom.js';
import { confirmAction, showToast } from './modals.js';
import { bindThemeToggles } from './theme.js';

const NAV_GROUPS = [
  {
    section: 'Workspace',
    items: [
      { route: 'dashboard', label: 'Dashboard' },
      { route: 'universes', label: 'Universes' },
      { route: 'stories', label: 'Stories & Seasons' },
      { route: 'episodes', label: 'Episodes' },
      { route: 'editor', label: 'Markdown Editor' }
    ]
  },
  {
    section: 'Lore & Continuity',
    items: [
      { route: 'characters', label: 'Characters' },
      { route: 'clues', label: 'Mystery & Clues' },
      { route: 'connections', label: 'Connections' }
    ]
  }
];

let beforeLeaveCheck = null;

/**
 * Registers an optional guard (e.g. unsaved editor changes) before switching routes.
 * @param {(() => boolean) | null} fn
 */
export function setRouteLeaveGuard(fn) {
  beforeLeaveCheck = fn;
}

export function parseStudioHash() {
  const raw = window.location.hash.replace(/^#\/?/, '');
  const [routePart, queryPart] = raw.split('?');
  const route = routePart || 'dashboard';
  const params = new URLSearchParams(queryPart || '');
  return { route, params };
}

export function navigateStudio(route, queryObj = {}) {
  const search = new URLSearchParams();
  Object.entries(queryObj).forEach(([key, val]) => {
    if (val !== null && val !== undefined && val !== '') {
      search.set(key, String(val));
    }
  });
  const qsString = search.toString();
  const nextHash = `#/${route}${qsString ? `?${qsString}` : ''}`;
  if (window.location.hash === nextHash) {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = nextHash;
  }
}

export function setActiveNav(route) {
  const sidebar = qs('#studio-sidebar');
  if (!sidebar) return;

  sidebar.querySelectorAll('.studio-nav [data-route]').forEach((link) => {
    const isActive = link.dataset.route === route;
    link.classList.toggle('studio-nav__link--active', isActive);
    if (isActive) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  });
}

export function setTopbar({ title, actionsHtml = '' }) {
  const titleEl = qs('#studio-page-title');
  const actionsEl = qs('#studio-topbar-actions');
  if (titleEl) titleEl.textContent = title;
  if (actionsEl) actionsEl.innerHTML = actionsHtml;
}

function renderSidebarHtml(email) {
  const groupsHtml = NAV_GROUPS.map((group) => {
    const linksHtml = group.items
      .map((item) => `
        <a class="studio-nav__link" href="#/${escapeHtml(item.route)}" data-route="${escapeHtml(item.route)}">
          <span>${escapeHtml(item.label)}</span>
        </a>
      `)
      .join('');

    return `
      <div class="studio-nav__section">${escapeHtml(group.section)}</div>
      ${linksHtml}
    `;
  }).join('');

  return `
    <div>
      <a class="brand" href="#/dashboard" style="padding: 4px 6px;">
        <span class="brand__mark" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="4"/>
            <ellipse cx="12" cy="12" rx="10" ry="4.5" transform="rotate(-24 12 12)"/>
          </svg>
        </span>
        <span>Universe Studio</span>
      </a>
      <nav class="studio-nav" aria-label="Studio navigation">
        ${groupsHtml}
        <div class="studio-nav__section">Public</div>
        <a class="studio-nav__link" href="${appUrl('index.html')}">
          <span>Public Website</span>
        </a>
      </nav>
    </div>
    <div class="studio-user-box">
      <div>
        <div class="form-hint">Signed in as</div>
        <div class="studio-user-box__email">${escapeHtml(email || 'Owner')}</div>
      </div>
      <button type="button" id="signout-btn" class="btn btn--secondary btn--sm btn--block">
        Sign out
      </button>
    </div>
  `;
}

function setupMobileSidebar() {
  const toggleBtn = qs('#mobile-nav-toggle');
  const sidebar = qs('#studio-sidebar');
  if (!toggleBtn || !sidebar) return;

  toggleBtn.addEventListener('click', () => {
    const isOpen = sidebar.classList.toggle('is-open');
    toggleBtn.setAttribute('aria-expanded', String(isOpen));
  });

  sidebar.addEventListener('click', (event) => {
    if (event.target.closest('a') && sidebar.classList.contains('is-open')) {
      sidebar.classList.remove('is-open');
      toggleBtn.setAttribute('aria-expanded', 'false');
    }
  });

  document.addEventListener('click', (event) => {
    if (
      sidebar.classList.contains('is-open') &&
      !sidebar.contains(event.target) &&
      !toggleBtn.contains(event.target)
    ) {
      sidebar.classList.remove('is-open');
      toggleBtn.setAttribute('aria-expanded', 'false');
    }
  });
}

/**
 * Authenticates ONCE, mounts the persistent sidebar, and handles instant SPA view switching.
 * @param {(route: string, params: URLSearchParams) => Promise<void>} onRouteChange
 */
export async function bootStudioShell(onRouteChange) {
  bindThemeToggles();
  const user = await requireAuth();
  if (!user) return;

  const sidebar = qs('#studio-sidebar');
  sidebar.innerHTML = renderSidebarHtml(user.email);

  qs('#auth-gate-loader').hidden = true;
  qs('#studio-shell').hidden = false;

  setupMobileSidebar();

  const signoutBtn = qs('#signout-btn');
  signoutBtn.addEventListener('click', async () => {
    setButtonLoading(signoutBtn, true, 'Signing out...');
    try {
      clearAllStudioCache();
      await signOut();
      showToast('Signed out', 'info');
      window.location.replace(appUrl('auth/login.html?reason=signed_out'));
    } catch {
      showToast('Could not sign out cleanly. Try again.', 'error');
      setButtonLoading(signoutBtn, false);
    }
  });

  let currentHash = window.location.hash || '#/dashboard';
  let revertingHash = false;

  async function dispatchRoute() {
    if (revertingHash) {
      revertingHash = false;
      return;
    }

    if (beforeLeaveCheck && beforeLeaveCheck()) {
      const leave = await confirmAction({
        title: 'Discard unsaved changes?',
        message: 'You have unsaved edits in the editor. Leave without saving?',
        confirmLabel: 'Leave Editor',
        variant: 'danger'
      });
      if (!leave) {
        revertingHash = true;
        window.location.hash = currentHash;
        return;
      }
      setRouteLeaveGuard(null);
    }

    currentHash = window.location.hash || '#/dashboard';
    const { route, params } = parseStudioHash();
    setActiveNav(route);
    await onRouteChange(route, params, user);
  }

  window.addEventListener('hashchange', dispatchRoute);
  await dispatchRoute();
}
