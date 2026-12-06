/**
 * Universe Studio — Public Website Header & Footer Shell
 */

import { appUrl } from '../config.js';
import { getSession } from '../services/auth.js';
import { escapeHtml, qs } from './dom.js';
import { bindThemeToggles } from './theme.js';

const PUBLIC_NAV = [
  { id: 'stories', label: 'Stories', href: 'index.html' },
  { id: 'characters', label: 'Characters', href: 'characters.html' },
  { id: 'lore', label: 'Universe Lore', href: 'lore.html' }
];

export async function initPublicShell(activeNav = 'stories') {
  const header = qs('#public-header');
  if (header) {
    const linksHtml = PUBLIC_NAV.map((item) => {
      const currentAttr = item.id === activeNav ? ' aria-current="page"' : '';
      return `<a class="public-nav-link" href="${appUrl(item.href)}"${currentAttr}>${escapeHtml(item.label)}</a>`;
    }).join('');

    header.innerHTML = `
      <a class="skip-link" href="#main-content">Skip to content</a>
      <div class="container site-header__inner">
        <a class="brand" href="${appUrl('index.html')}">
          <span class="brand__mark" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="4"/>
              <ellipse cx="12" cy="12" rx="10" ry="4.5" transform="rotate(-24 12 12)"/>
            </svg>
          </span>
          <span>Universe Studio</span>
        </a>
        <button type="button" id="public-nav-toggle" class="btn btn--secondary btn--sm public-nav-toggle" aria-expanded="false" aria-controls="public-nav-links">
          Menu
        </button>
        <nav id="public-nav-links" class="public-nav-links" aria-label="Public navigation">
          ${linksHtml}
          <button type="button" class="btn btn--ghost btn--sm" data-theme-toggle aria-pressed="false">Dark</button>
          <a id="nav-studio-link" class="btn btn--primary btn--sm" href="${appUrl('auth/login.html')}">Studio Sign In</a>
        </nav>
      </div>
    `;

    bindThemeToggles();

    const toggle = qs('#public-nav-toggle');
    const navLinks = qs('#public-nav-links');
    if (toggle && navLinks) {
      toggle.addEventListener('click', () => {
        const isOpen = navLinks.classList.toggle('is-open');
        toggle.setAttribute('aria-expanded', String(isOpen));
      });
    }

    getSession().then((session) => {
      const studioLink = qs('#nav-studio-link');
      if (!studioLink) return;
      if (session) {
        studioLink.href = appUrl('studio/index.html');
        studioLink.textContent = 'Open Studio';
      }
    }).catch(() => {});
  }

  const footer = qs('#public-footer');
  if (footer) {
    footer.innerHTML = `
      <div class="container" style="display: flex; flex-wrap: wrap; justify-content: space-between; gap: var(--space-3);">
        <span>Universe Studio &middot; Original Fiction &amp; Continuity Archive</span>
        <span>Only explicitly published content is visible here.</span>
      </div>
    `;
  }
}
