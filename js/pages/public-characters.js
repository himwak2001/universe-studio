import { appUrl } from '../config.js';
import {
  listPublicCharacters,
  listPublicStories,
  listPublicUniverses
} from '../services/public.js';
import { escapeHtml, qs, showAlert } from '../utils/dom.js';
import { initPublicShell } from '../utils/public-shell.js';

const state = {
  universes: [],
  stories: [],
  characters: [],
  universeMap: new Map(),
  storyMap: new Map()
};

function renderProfileField(label, value) {
  if (!value) return '';
  return `
    <div class="profile-block">
      <div class="profile-block__label">${escapeHtml(label)}</div>
      <p class="profile-block__text">${escapeHtml(value)}</p>
    </div>
  `;
}

function initialsFor(name) {
  return String(name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || '?';
}

function renderCharacters() {
  const container = qs('#public-characters-list');
  const universeId = qs('#pub-char-universe').value;
  const search = qs('#pub-char-search').value.trim().toLowerCase();

  const filtered = state.characters.filter((ch) => {
    if (universeId && ch.universe_id !== universeId) return false;
    if (search) {
      const hay = `${ch.name} ${ch.role_title} ${ch.description}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state__title">No published characters found</div>
        <div class="empty-state__desc">
          Characters appear here once their universe is published and their profile is marked public in the Studio.
        </div>
      </div>
    `;
    return;
  }

  container.innerHTML = filtered
    .map((ch) => {
      const universe = state.universeMap.get(ch.universe_id);
      const storyLinks = (ch.associated_story_ids || [])
        .map((id) => state.storyMap.get(id))
        .filter(Boolean)
        .map((st) => `<a class="badge badge--accent" href="${appUrl(`story.html?id=${encodeURIComponent(st.id)}`)}">${escapeHtml(st.title)}</a>`)
        .join('');

      const blocks = [
        renderProfileField('Background', ch.background),
        renderProfileField('Personality', ch.personality),
        renderProfileField('Motivations', ch.motivations),
        renderProfileField('Goals', ch.goals),
        renderProfileField('Relationships', ch.relationships_summary),
        renderProfileField('Character Arc', ch.character_arc)
      ].filter(Boolean).join('');

      return `
        <article class="card stack-sm">
          <div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: var(--space-3);">
            <div style="display: flex; align-items: center; gap: var(--space-3);">
              <div class="avatar-badge" aria-hidden="true">${escapeHtml(initialsFor(ch.name))}</div>
              <div>
                <div class="card__eyebrow">${escapeHtml(universe?.title || 'Universe')}</div>
                <h2 class="card__title" style="margin-bottom: 2px;">${escapeHtml(ch.name)}</h2>
                ${ch.role_title ? `<div class="muted" style="font-size: var(--text-sm);">${escapeHtml(ch.role_title)}</div>` : ''}
              </div>
            </div>
            ${storyLinks ? `<div class="toolbar">${storyLinks}</div>` : ''}
          </div>

          ${ch.description ? `<p style="margin-bottom: 0;">${escapeHtml(ch.description)}</p>` : ''}
          ${blocks ? `<div class="profile-section-grid">${blocks}</div>` : ''}
        </article>
      `;
    })
    .join('');
}

async function init() {
  initPublicShell('characters');

  try {
    const [universes, stories, characters] = await Promise.all([
      listPublicUniverses(),
      listPublicStories(),
      listPublicCharacters()
    ]);

    state.universes = universes;
    state.stories = stories;
    state.characters = characters;
    state.universeMap = new Map(universes.map((u) => [u.id, u]));
    state.storyMap = new Map(stories.map((s) => [s.id, s]));

    const select = qs('#pub-char-universe');
    select.innerHTML = '<option value="">All Universes</option>' +
      universes.map((u) => `<option value="${escapeHtml(u.id)}">${escapeHtml(u.title)}</option>`).join('');

    renderCharacters();
  } catch (err) {
    showAlert(qs('#public-chars-alert'), err?.message || 'Unable to load characters.', 'error');
    qs('#public-characters-list').innerHTML = '';
  }

  qs('#pub-char-universe').addEventListener('change', renderCharacters);
  qs('#pub-char-search').addEventListener('input', renderCharacters);
}

document.addEventListener('DOMContentLoaded', init);
