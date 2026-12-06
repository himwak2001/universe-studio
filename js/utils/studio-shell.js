/**
 * Universe Studio — Shared Authenticated Studio Shell
 * Handles auth verification, consistent sidebar navigation, mobile drawer, and sign-out.
 */

import { appUrl } from '../config.js';
import { requireAuth, signOut } from '../services/auth.js';
import { escapeHtml, qs, setButtonLoading } from './dom.js';
import { showToast } from './modals.js';

const NAV_GROUPS = [
  {
    section: 'Workspace',
    items: [
      { id: 'dashboard', label: 'Dashboard', href: 'studio/index.html' },
      { id: 'universes', label: 'Universes', href: 'studio/universes.html' },
      { id: 'stories', label: 'Stories & Episodes', href: 'studio/stories.html' },
      { id: 'editor', label: 'Episode Editor', href: 'studio/editor.html' }
    ]
  },
  {
    section: 'Lore & Continuity',
    items: [
      { id: 'characters', label: 'Characters', href: 'studio/characters.html' },
      { id: 'clues', label: 'Mystery & Clues', href: 'studio/clues.html' },
      { id: 'connections', label: 'Connections', href: 'studio/connections.html' }
    ]
  },
  {
    section: 'Public View',
    items: [
      { id: 'public', label: 'Public Website', href: 'index.html' }
    ]
  }
];

function renderNavHtml(activeNav) {
  return NAV_GROUPS.map((group) => {
    const linksHtml = group.items
      .map((item) => {
        if (!item.href) {
          return `
            <span class="studio-nav__link studio-nav__link--disabled" aria-disabled="true">
              <span>${escapeHtml(item.label)}</span>
              <span class="badge badge--info">${escapeHtml(item.badge || 'Soon')}</span>
            </span>
          `;
        }
        const activeClass = item.id === activeNav ? ' studio-nav__link--active' : '';
        return `
          <a class="studio-nav__link${activeClass}" href="${appUrl(item.href)}">
            <span>${escapeHtml(item.label)}</span>
          </a>
        `;
      })
      .join('');

    return `
      <div class="studio-nav__section">${escapeHtml(group.section)}</div>
      ${linksHtml}
    `;
  }).join('');
}

function setupMobileSidebar() {
  const toggleBtn = qs('#mobile-nav-toggle');
  const sidebar = qs('#studio-sidebar');
  if (!toggleBtn || !sidebar) return;

  toggleBtn.addEventListener('click', () => {
    const isOpen = sidebar.classList.toggle('is-open');
    toggleBtn.setAttribute('aria-expanded', String(isOpen));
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
 * Verifies authentication and mounts the shared Studio shell.
 * @param {object} options
 * @param {string} options.activeNav
 * @param {string} options.pageTitle
 * @returns {Promise<import('@supabase/supabase-js').User | null>}
 */
export async function initStudioShell({ activeNav, pageTitle }) {
  const user = await requireAuth();
  if (!user) return null;

  const sidebar = qs('#studio-sidebar');
  if (sidebar) {
    sidebar.innerHTML = `
      <div>
        <a class="brand" href="${appUrl('studio/index.html')}">
          <span class="brand__mark" aria-hidden="true">U</span>
          <span>Universe Studio</span>
        </a>
        <nav class="studio-nav" aria-label="Studio navigation">
          ${renderNavHtml(activeNav)}
        </nav>
      </div>
      <div class="studio-user-box">
        <div>
          <div class="form-hint">Signed in as</div>
          <div class="studio-user-box__email">${escapeHtml(user.email || 'Authenticated User')}</div>
        </div>
        <button type="button" id="signout-btn" class="btn btn--secondary btn--sm btn--block">
          Sign Out
        </button>
      </div>
    `;
  }

  const titleEl = qs('#studio-page-title');
  if (titleEl) {
    titleEl.textContent = pageTitle;
  }

  const loader = qs('#auth-gate-loader');
  const shell = qs('#studio-shell');
  if (loader) loader.hidden = true;
  if (shell) shell.hidden = false;

  setupMobileSidebar();

  const signoutBtn = qs('#signout-btn');
  if (signoutBtn) {
    signoutBtn.addEventListener('click', async () => {
      setButtonLoading(signoutBtn, true, 'Signing out...');
      try {
        await signOut();
        showToast('Signed out', 'info');
        window.location.replace(appUrl('auth/login.html?reason=signed_out'));
      } catch (err) {
        console.error('Sign out failed:', err);
        showToast('Could not sign out cleanly. Try again.', 'error');
        setButtonLoading(signoutBtn, false);
      }
    });
  }

  return user;
}
