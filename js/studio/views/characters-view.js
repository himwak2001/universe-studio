import { createCharacter, deleteCharacter, listCharacters, updateCharacter } from '../../services/characters.js';
import { listEpisodesWithStories } from '../../services/episodes.js';
import { listStories } from '../../services/stories.js';
import { getCached, invalidateCache } from '../../services/studio-cache.js';
import { listUniverses } from '../../services/universes.js';
import { clearAlert, escapeHtml, qs, setButtonLoading, showAlert } from '../../utils/dom.js';
import { isValidSlug, slugify } from '../../utils/format.js';
import { confirmAction, showToast } from '../../utils/modals.js';
import { setTopbar } from '../../utils/studio-shell.js';

export async function mountCharactersView(root) {
  setTopbar({
    title: 'Characters',
    actionsHtml: `<button type="button" id="new-character-btn" class="btn btn--primary btn--sm">+ New Character</button>`
  });

  root.innerHTML = `
    <div id="characters-alert" class="alert" role="alert" hidden></div>

    <div class="workspace-split">
      <section class="card">
        <div class="section-header">
          <h2 class="card__title" style="margin: 0;">Character Roster</h2>
        </div>
        <div class="form-stack" style="margin-bottom: var(--space-4);">
          <div class="form-field">
            <label class="form-label" for="char-universe-filter">Universe</label>
            <select id="char-universe-filter" class="form-select"><option value="">All Universes</option></select>
          </div>
          <div class="form-field">
            <label class="form-label" for="char-search">Search</label>
            <input id="char-search" class="form-input" type="search" placeholder="Name or role...">
          </div>
        </div>
        <div id="characters-list" class="item-list"><div class="muted">Loading characters...</div></div>
      </section>

      <section class="card">
        <div class="section-header">
          <div>
            <div class="card__eyebrow" id="char-form-eyebrow">New Character</div>
            <h2 class="card__title" id="char-form-title" style="margin: 0;">Create Character</h2>
          </div>
          <span id="char-visibility-badge" class="badge badge--warning">Private Only</span>
        </div>

        <form id="character-form" class="form-stack" novalidate>
          <div class="form-row-2">
            <div class="form-field">
              <label class="form-label" for="ch-universe">Universe</label>
              <select id="ch-universe" class="form-select" required></select>
            </div>
            <div class="form-field">
              <label class="form-label" for="ch-role">Role / Title</label>
              <input id="ch-role" class="form-input" type="text" placeholder="e.g. Chief Archivist">
            </div>
          </div>

          <div class="form-row-2">
            <div class="form-field">
              <label class="form-label" for="ch-name">Character Name</label>
              <input id="ch-name" class="form-input" type="text" required>
            </div>
            <div class="form-field">
              <label class="form-label" for="ch-slug">URL Slug</label>
              <input id="ch-slug" class="form-input" type="text" required>
            </div>
          </div>

          <label class="form-check" for="ch-public">
            <input type="checkbox" id="ch-public">
            <div>
              <div class="form-check__title">Publish Character Profile</div>
              <div class="form-check__desc">Allow public visitors to read public profile fields when the universe is published</div>
            </div>
          </label>

          <div class="form-field">
            <label class="form-label" for="ch-description">Overview / Description</label>
            <textarea id="ch-description" class="form-textarea"></textarea>
          </div>

          <div class="form-row-2">
            <div class="form-field">
              <label class="form-label" for="ch-background">Background</label>
              <textarea id="ch-background" class="form-textarea"></textarea>
            </div>
            <div class="form-field">
              <label class="form-label" for="ch-personality">Personality</label>
              <textarea id="ch-personality" class="form-textarea"></textarea>
            </div>
          </div>

          <div class="form-row-2">
            <div class="form-field">
              <label class="form-label" for="ch-motivations">Motivations</label>
              <textarea id="ch-motivations" class="form-textarea"></textarea>
            </div>
            <div class="form-field">
              <label class="form-label" for="ch-goals">Goals</label>
              <textarea id="ch-goals" class="form-textarea"></textarea>
            </div>
          </div>

          <div class="form-row-2">
            <div class="form-field">
              <label class="form-label" for="ch-relationships">Relationships</label>
              <textarea id="ch-relationships" class="form-textarea"></textarea>
            </div>
            <div class="form-field">
              <label class="form-label" for="ch-arc">Character Development / Arc</label>
              <textarea id="ch-arc" class="form-textarea"></textarea>
            </div>
          </div>

          <div class="form-row-2">
            <div class="form-field">
              <label class="form-label" for="ch-first-story">First Appearance Story</label>
              <select id="ch-first-story" class="form-select"><option value="">None specified</option></select>
            </div>
            <div class="form-field">
              <label class="form-label" for="ch-first-episode">First Appearance Episode</label>
              <select id="ch-first-episode" class="form-select"><option value="">None specified</option></select>
            </div>
          </div>

          <div class="form-field">
            <span class="form-label">Associated Stories</span>
            <div id="ch-associated-stories" class="checkbox-grid"></div>
          </div>

          <div class="private-panel">
            <div class="private-panel__label">Private Character Notes (Never Published)</div>
            <textarea id="ch-private-notes" class="form-textarea" placeholder="Hidden true identity, future betrayals..."></textarea>
          </div>

          <div class="toolbar" style="justify-content: space-between;">
            <button type="submit" id="ch-save-btn" class="btn btn--primary">Save Character</button>
            <button type="button" id="ch-delete-btn" class="btn btn--danger" hidden>Delete</button>
          </div>
        </form>
      </section>
    </div>
  `;

  const state = { universes: [], stories: [], episodes: [], characters: [], selectedId: null, slugTouched: false };

  function populateEpisodeOptions(storyId, selectedEpId = '') {
    const eps = storyId ? state.episodes.filter((e) => e.story_id === storyId) : [];
    const el = qs('#ch-first-episode');
    el.innerHTML = '<option value="">None specified</option>' +
      eps.sort((a, b) => a.episode_number - b.episode_number)
        .map((e) => `<option value="${escapeHtml(e.id)}">Ep ${e.episode_number}: ${escapeHtml(e.title)}</option>`).join('');
    el.value = eps.some((e) => e.id === selectedEpId) ? selectedEpId : '';
  }

  function populateStoryPickers(universeId, storyId = '', epId = '', assocIds = []) {
    const stories = state.stories.filter((s) => s.universe_id === universeId);
    const fs = qs('#ch-first-story');
    fs.innerHTML = '<option value="">None specified</option>' +
      stories.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.title)}</option>`).join('');
    fs.value = stories.some((s) => s.id === storyId) ? storyId : '';
    populateEpisodeOptions(fs.value, epId);

    const box = qs('#ch-associated-stories');
    if (stories.length === 0) {
      box.innerHTML = '<span class="muted">No stories in this universe yet.</span>';
      return;
    }
    const set = new Set(assocIds || []);
    box.innerHTML = stories.map((s) => `
      <label class="checkbox-pill">
        <input type="checkbox" value="${escapeHtml(s.id)}" ${set.has(s.id) ? 'checked' : ''}>
        <span>${escapeHtml(s.title)}</span>
      </label>
    `).join('');
  }

  function renderList() {
    const container = qs('#characters-list');
    if (state.universes.length === 0) {
      container.innerHTML = `<div class="empty-state"><div class="empty-state__title">Create a universe first</div><a class="btn btn--primary btn--sm" href="#/universes?action=new">Go to Universes</a></div>`;
      return;
    }
    const uFilter = qs('#char-universe-filter').value;
    const q = qs('#char-search').value.trim().toLowerCase();
    const filtered = state.characters.filter((c) => (!uFilter || c.universe_id === uFilter) && (!q || `${c.name} ${c.role_title}`.toLowerCase().includes(q)));

    if (filtered.length === 0) {
      container.innerHTML = `<div class="empty-state"><div class="empty-state__title">No characters found</div><div class="empty-state__desc">Add a character using the form.</div></div>`;
      return;
    }

    container.innerHTML = filtered.map((ch) => `
      <button type="button" class="item-row${ch.id === state.selectedId ? ' item-row--selected' : ''}" data-char-id="${escapeHtml(ch.id)}" style="width: 100%; text-align: left; cursor: pointer;">
        <div class="item-row__main">
          <div class="item-row__title">${escapeHtml(ch.name)}</div>
          <div class="item-row__meta">${escapeHtml(ch.role_title || 'No role')} &middot; ${escapeHtml(ch.universes?.title || 'Universe')}</div>
        </div>
        <span class="badge ${ch.is_public ? 'badge--success' : 'badge--warning'}">${ch.is_public ? 'Public' : 'Private'}</span>
      </button>
    `).join('');

    container.querySelectorAll('[data-char-id]').forEach((btn) => {
      btn.addEventListener('click', () => populateForm(state.characters.find((c) => c.id === btn.dataset.charId) || null));
    });
  }

  function populateForm(ch) {
    clearAlert(qs('#characters-alert'));
    if (!ch) {
      state.selectedId = null;
      state.slugTouched = false;
      qs('#char-form-eyebrow').textContent = 'New Character';
      qs('#char-form-title').textContent = 'Create Character';
      qs('#char-visibility-badge').textContent = 'Private Only';
      qs('#char-visibility-badge').className = 'badge badge--warning';
      qs('#character-form').reset();
      const defU = qs('#char-universe-filter').value || state.universes[0]?.id || '';
      qs('#ch-universe').value = defU;
      qs('#ch-delete-btn').hidden = true;
      populateStoryPickers(defU);
      renderList();
      return;
    }

    state.selectedId = ch.id;
    state.slugTouched = true;
    qs('#char-form-eyebrow').textContent = 'Edit Character';
    qs('#char-form-title').textContent = ch.name;
    qs('#char-visibility-badge').textContent = ch.is_public ? 'Public Profile' : 'Private Only';
    qs('#char-visibility-badge').className = `badge ${ch.is_public ? 'badge--success' : 'badge--warning'}`;
    qs('#ch-universe').value = ch.universe_id;
    qs('#ch-role').value = ch.role_title || '';
    qs('#ch-name').value = ch.name;
    qs('#ch-slug').value = ch.slug;
    qs('#ch-public').checked = Boolean(ch.is_public);
    qs('#ch-description').value = ch.description || '';
    qs('#ch-background').value = ch.background || '';
    qs('#ch-personality').value = ch.personality || '';
    qs('#ch-motivations').value = ch.motivations || '';
    qs('#ch-goals').value = ch.goals || '';
    qs('#ch-relationships').value = ch.relationships_summary || '';
    qs('#ch-arc').value = ch.character_arc || '';
    qs('#ch-private-notes').value = ch.private_notes || '';
    qs('#ch-delete-btn').hidden = false;
    populateStoryPickers(ch.universe_id, ch.first_appearance_story_id || '', ch.first_appearance_episode_id || '', ch.associated_story_ids || []);
    renderList();
  }

  qs('#char-universe-filter').addEventListener('change', renderList);
  qs('#char-search').addEventListener('input', renderList);
  qs('#new-character-btn').addEventListener('click', () => populateForm(null));
  qs('#ch-universe').addEventListener('change', (e) => populateStoryPickers(e.target.value));
  qs('#ch-first-story').addEventListener('change', (e) => populateEpisodeOptions(e.target.value));
  qs('#ch-name').addEventListener('input', (e) => {
    if (!state.selectedId && !state.slugTouched) qs('#ch-slug').value = slugify(e.target.value);
  });
  qs('#ch-slug').addEventListener('input', () => { state.slugTouched = true; });

  qs('#character-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const alertEl = qs('#characters-alert');
    clearAlert(alertEl);
    const universeId = qs('#ch-universe').value;
    const name = qs('#ch-name').value.trim();
    const slug = qs('#ch-slug').value.trim().toLowerCase();
    if (!universeId) return showAlert(alertEl, 'Create a universe first.', 'error');
    if (!name) return showAlert(alertEl, 'Character name is required.', 'error');
    if (!isValidSlug(slug)) return showAlert(alertEl, 'Slug must use lowercase letters, numbers, and hyphens.', 'error');

    const payload = {
      universe_id: universeId,
      name,
      slug,
      role_title: qs('#ch-role').value.trim(),
      description: qs('#ch-description').value.trim(),
      background: qs('#ch-background').value.trim(),
      personality: qs('#ch-personality').value.trim(),
      motivations: qs('#ch-motivations').value.trim(),
      goals: qs('#ch-goals').value.trim(),
      relationships_summary: qs('#ch-relationships').value.trim(),
      character_arc: qs('#ch-arc').value.trim(),
      first_appearance_story_id: qs('#ch-first-story').value || null,
      first_appearance_episode_id: qs('#ch-first-episode').value || null,
      associated_story_ids: Array.from(qs('#ch-associated-stories').querySelectorAll('input:checked')).map((i) => i.value),
      private_notes: qs('#ch-private-notes').value,
      is_public: qs('#ch-public').checked
    };

    const btn = qs('#ch-save-btn');
    setButtonLoading(btn, true, 'Saving...');
    try {
      const saved = state.selectedId
        ? await updateCharacter(state.selectedId, payload)
        : await createCharacter(payload);
      showToast(state.selectedId ? 'Character updated' : 'Character created', 'success');
      invalidateCache('characters');
      state.characters = await getCached('characters', () => listCharacters(), { force: true });
      populateForm(saved);
    } catch (err) {
      showAlert(alertEl, err?.message || 'Could not save character.', 'error');
    } finally {
      setButtonLoading(btn, false);
    }
  });

  qs('#ch-delete-btn').addEventListener('click', async () => {
    const cur = state.characters.find((c) => c.id === state.selectedId);
    if (!cur) return;
    const ok = await confirmAction({
      title: `Delete "${cur.name}"?`,
      message: 'This permanently deletes this character profile.',
      confirmLabel: 'Delete',
      variant: 'danger'
    });
    if (!ok) return;
    try {
      await deleteCharacter(cur.id);
      showToast('Character deleted', 'info');
      invalidateCache('characters');
      state.characters = await getCached('characters', () => listCharacters(), { force: true });
      populateForm(state.characters[0] || null);
    } catch (err) {
      showAlert(qs('#characters-alert'), err?.message || 'Could not delete character.', 'error');
    }
  });

  try {
    const [universes, stories, episodes, characters] = await Promise.all([
      getCached('universes', listUniverses),
      getCached('stories', () => listStories()),
      getCached('episodes_all', listEpisodesWithStories),
      getCached('characters', () => listCharacters())
    ]);
    state.universes = universes;
    state.stories = stories;
    state.episodes = episodes;
    state.characters = characters;
    qs('#char-universe-filter').innerHTML = '<option value="">All Universes</option>' + universes.map((u) => `<option value="${escapeHtml(u.id)}">${escapeHtml(u.title)}</option>`).join('');
    qs('#ch-universe').innerHTML = universes.length ? universes.map((u) => `<option value="${escapeHtml(u.id)}">${escapeHtml(u.title)}</option>`).join('') : '<option value="">Create a universe first</option>';
    populateForm(characters[0] || null);
  } catch (err) {
    showAlert(qs('#characters-alert'), err?.message || 'Failed to load characters.', 'error');
  }
}
