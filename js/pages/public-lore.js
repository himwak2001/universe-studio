import {
  listPublicClues,
  listPublicConnections,
  listPublicUniverses
} from '../services/public.js';
import { escapeHtml, qs, showAlert } from '../utils/dom.js';
import { formatConnectionType, formatStatusLabel, revealBadgeClass } from '../utils/format.js';
import { initPublicShell } from '../utils/public-shell.js';

const state = {
  universes: [],
  clues: [],
  connections: [],
  universeMap: new Map()
};

function renderAll() {
  const universeId = qs('#pub-lore-universe').value;
  renderUniverses(universeId);
  renderClues(universeId);
  renderConnections(universeId);
}

function renderUniverses(universeId) {
  const container = qs('#lore-universes-list');
  const items = universeId
    ? state.universes.filter((u) => u.id === universeId)
    : state.universes;

  if (items.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state__title">No published universes yet</div>
        <div class="empty-state__desc">Publish a universe in the Studio to display its overview and world rules here.</div>
      </div>
    `;
    return;
  }

  container.innerHTML = items
    .map((u) => `
      <article class="card stack-sm">
        <div>
          <div class="card__eyebrow">Published Universe</div>
          <h3 class="card__title">${escapeHtml(u.title)}</h3>
          ${u.tagline ? `<p style="color: var(--color-cyan); margin-bottom: var(--space-2);">${escapeHtml(u.tagline)}</p>` : ''}
        </div>
        ${u.description ? `<p style="margin-bottom: 0; white-space: pre-line;">${escapeHtml(u.description)}</p>` : ''}
        ${u.world_rules ? `
          <div class="profile-block">
            <div class="profile-block__label">World Rules &amp; Canon</div>
            <p class="profile-block__text">${escapeHtml(u.world_rules)}</p>
          </div>
        ` : ''}
      </article>
    `)
    .join('');
}

function renderClues(universeId) {
  const container = qs('#lore-clues-list');
  const items = universeId
    ? state.clues.filter((c) => c.universe_id === universeId)
    : state.clues;

  if (items.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state__title">No public clues listed</div>
        <div class="empty-state__desc">Only clues marked public inside a published universe appear here.</div>
      </div>
    `;
    return;
  }

  container.innerHTML = items
    .map((cl) => {
      const universe = state.universeMap.get(cl.universe_id);
      const meaningHtml = cl.reveal_status === 'REVEALED' && cl.revealed_meaning
        ? `
          <div class="profile-block" style="border-color: rgba(52, 211, 153, 0.35);">
            <div class="profile-block__label" style="color: var(--color-success);">Revealed Meaning</div>
            <p class="profile-block__text">${escapeHtml(cl.revealed_meaning)}</p>
          </div>
        `
        : `<p class="form-hint" style="margin: 0;">Mystery status: ${escapeHtml(formatStatusLabel(cl.reveal_status))} — true meaning remains unrevealed.</p>`;

      return `
        <article class="card stack-sm">
          <div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: var(--space-3);">
            <div>
              <div class="card__eyebrow">${escapeHtml(universe?.title || 'Universe')} &middot; ${escapeHtml(cl.clue_code)}</div>
              <h3 class="card__title" style="margin: 0;">${escapeHtml(cl.title)}</h3>
            </div>
            <span class="badge ${revealBadgeClass(cl.reveal_status)}">${escapeHtml(formatStatusLabel(cl.reveal_status))}</span>
          </div>
          ${cl.description ? `<p style="margin: 0;">${escapeHtml(cl.description)}</p>` : ''}
          ${cl.first_appearance ? `<div class="form-hint">First appearance: ${escapeHtml(cl.first_appearance)}</div>` : ''}
          ${meaningHtml}
        </article>
      `;
    })
    .join('');
}

function renderConnections(universeId) {
  const container = qs('#lore-connections-list');
  const items = universeId
    ? state.connections.filter((c) => c.universe_id === universeId)
    : state.connections;

  if (items.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state__title">No public connections listed</div>
        <div class="empty-state__desc">Cross-story links marked publicly visible appear here.</div>
      </div>
    `;
    return;
  }

  container.innerHTML = items
    .map((conn) => {
      const universe = state.universeMap.get(conn.universe_id);
      return `
        <article class="card stack-sm">
          <div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: var(--space-3);">
            <div>
              <div class="card__eyebrow">${escapeHtml(universe?.title || 'Universe')}</div>
              <h3 class="card__title" style="margin: 0;">${escapeHtml(conn.title)}</h3>
            </div>
            <span class="badge badge--accent">${escapeHtml(formatConnectionType(conn.connection_type))}</span>
          </div>
          <div class="item-row__meta">
            <span>${escapeHtml(conn.source_type)}: ${escapeHtml(conn.source_label)}</span>
            <span>&rarr;</span>
            <span>${escapeHtml(conn.target_type)}: ${escapeHtml(conn.target_label)}</span>
          </div>
          ${conn.description ? `<p class="muted" style="margin: 0;">${escapeHtml(conn.description)}</p>` : ''}
        </article>
      `;
    })
    .join('');
}

async function init() {
  await initPublicShell('lore');

  const requestedUniverse = new URLSearchParams(window.location.search).get('universe');

  try {
    const [universes, clues, connections] = await Promise.all([
      listPublicUniverses(),
      listPublicClues(),
      listPublicConnections()
    ]);

    state.universes = universes;
    state.clues = clues;
    state.connections = connections;
    state.universeMap = new Map(universes.map((u) => [u.id, u]));

    const select = qs('#pub-lore-universe');
    select.innerHTML = '<option value="">All Published Universes</option>' +
      universes.map((u) => `<option value="${escapeHtml(u.id)}">${escapeHtml(u.title)}</option>`).join('');
    if (requestedUniverse && state.universeMap.has(requestedUniverse)) {
      select.value = requestedUniverse;
    }

    renderAll();
  } catch (err) {
    showAlert(qs('#public-lore-alert'), err?.message || 'Unable to load universe lore.', 'error');
    qs('#lore-universes-list').innerHTML = '';
  }

  qs('#pub-lore-universe').addEventListener('change', renderAll);
}

document.addEventListener('DOMContentLoaded', init);
